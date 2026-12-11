/**
 * 作業領域の登録・変更とGit操作が、元の実行枠の境界を守ることを確認する。
 *
 * @packageDocumentation
 * @responsibility Gitや保存の処置、ロックの前後、公開する結果を実ファイルで確かめる。
 * @trace RFD-IT-013
 * @trace PRL-IT-013
 * @level IT
 * @scope リポジトリ、作業領域、実行枠
 * @boundary RFD-IT-013=Direct Boundary: Host所有→借用Tree→Git固定・Reviewer投影
 */

import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import { createServer } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { deflateSync } from "node:zlib";
import {
  admitAuthorizedWorkAttempt,
  cancelAuthorizedWorkAttempt,
  answerAuthorizedWorkDecision,
  applyAuthorizedWorkDecision,
  closeAuthorizedWorkDecision,
  createAuthorizedWorkDefinition,
  listAuthorizedWorkspaces,
  readWorkAttemptState,
  readWorkWriteRecovery,
  registerAuthorizedWorkDecision,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  getRepository,
  readFile,
  readRepositoryEntries,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import {
  bindWorkExternalSendPolicySource,
  inspectBorrowedExecutionTarget,
  isExecutionRelativePath,
  prepareExecutionStorageIgnore,
  prepareReviewerWorkspace,
  prepareWorkExecutionMount,
  readBorrowedExecutionBinding,
  readExecutionFile,
  readOwnedReviewerWorkspace,
  verifyOwnedOperationManagementMountBinding,
} from "../../../coordinator/src/lifecycle/host.ts";
import { verifyProviderOperationMount } from "../../../coordinator/src/lifecycle/selection.ts";
import { prepareWorkspaceWorkAttempt } from "../../../coordinator/src/lifecycle/workspace.ts";
import {
  openFixtureTaskHost,
  startFixtureTaskHost,
} from "../../../coordinator/tests/support/task-host-fixture.ts";
import {
  closeVerificationWorkspace,
  prepareVerificationWorkspace,
  readVerificationWorkspaceOutput,
} from "../../../coordinator/tests/support/workspace-task-fixture.ts";
import {
  createRepositoryTestDirectory,
  prepareFixtureRecovery,
} from "../../../execution-model/tests/support/repository-test-directory.ts";
import { executeWorkAttemptOperation } from "../../src/service/attempt-operation.ts";
import { createWorkStorageTarget } from "../../src/service/work-access.ts";
import { executeRepositoryAction } from "../../src/service/repository.ts";
import {
  createWorkspace,
  deleteWorkspace,
  executeWorkspaceRegistrationMutation,
  executeWorkspaceSubmodules,
} from "../../src/service/workspace.ts";
import { handleRepositoryAction } from "../../src/transport/http.ts";
import { classifyRepositoryActionFailure } from "../../src/transport/outcome.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage.ts";

/** 現行マージが未検証値を文字列化せず、認可やGit操作の前に拒否する。 @trace PRL-IT-013 */
test("登録済みWorkspaceのマージは入力を文字列化しない", () => {
  const convert = () => assert.fail("source commit must not be coerced");
  for (const sourceCommit of [
    { toString: convert, valueOf: convert, [Symbol.toPrimitive]: convert },
    new Proxy({}, { get: convert }),
  ]) {
    assert.deepEqual(
      executeWorkspaceRegistrationMutation(
        {
          root: { directory: "" },
          principalId: "fixture",
          authorizeWorkWrite: () => assert.fail("invalid input reached access"),
        },
        "00000000-0000-4000-8000-000000000001",
        { kind: "merge", sourceCommit: sourceCommit as unknown as string },
      ),
      { status: "blocked", reason: "invalid_input" },
    );
  }
});

function lockGeneration(file: string): string {
  const { generation } = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(typeof generation, "string");
  return generation;
}

function splitWorkspaceFixture(
  t: TestContext,
  prefix: string,
  prepareStorage = true,
) {
  const directory = createRepositoryTestDirectory(prefix);
  t.after(directory.cleanup);
  const root = directory.path;
  const git = (...args: string[]) => fixtureGit(root, args);
  git("init", "--quiet", "--template=");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "# fixture\n");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--allow-empty",
    "-qm",
    "base",
  );
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  const authority = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  if (prepareStorage)
    assert.equal(
      prepareFixtureWorkStorage(authority, () =>
        prepareExecutionStorageIgnore(repository.capability),
      ).status,
      "ready",
    );
  const input = {
    name: "調査用の作業領域",
    baseCommit: git("rev-parse", "HEAD"),
    baseBranch: git("symbolic-ref", "--short", "HEAD"),
  };
  return { root, git, authority, input };
}

/**
 * 子（サブモジュール）の一覧と手動の展開が、DirectとIsolationで同じ規則になることを確認する。
 * @trace RFD-IT-029 RFD-IT-013
 * @boundary 実Gitの親子リポジトリ。通信しない。
 */
test("子の一覧と手動の展開はDirectとIsolationで同じ状態と結果を返す", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-submodule-",
  );
  const childGit = (directory: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        directory,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.test",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.autocrlf=false",
        ...args,
      ],
      { encoding: "utf8", windowsHide: true },
    ).trim();
  const upstream = path.join(root, "fixture-child");
  fs.mkdirSync(upstream);
  childGit(upstream, "init", "--quiet");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "pinned\n");
  childGit(upstream, "add", "--", "pinned.txt");
  childGit(upstream, "commit", "--quiet", "-m", "Pinned child");
  const pinned = childGit(upstream, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "newer\n");
  childGit(upstream, "commit", "--quiet", "-am", "Newer child");
  const newer = childGit(upstream, "rev-parse", "HEAD");
  fs.appendFileSync(
    path.join(root, ".git", "info", "exclude"),
    "fixture-child/\n",
  );
  git(
    "-c",
    "protocol.file.allow=always",
    "submodule",
    "add",
    "--quiet",
    "--",
    upstream,
    "deps/lib",
  );
  const directChild = path.join(root, "deps", "lib");
  childGit(directChild, "checkout", "--detach", "--quiet", pinned);
  git("add", "--", ".gitmodules", "deps/lib");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-qm",
    "add child",
  );
  let readable = true;
  const access = {
    root: authority.root,
    principalId: authority.principalId,
    authorizeWorkRead: () => readable,
    authorizeWorkWrite: authority.revalidate,
  } as unknown as Parameters<typeof executeWorkspaceSubmodules>[0];
  const states = (workspaceId: string) => {
    const listed = executeWorkspaceSubmodules(access, workspaceId, {
      kind: "list",
    });
    assert.equal(listed.status, "available", JSON.stringify(listed));
    return (
      listed as Extract<typeof listed, { status: "available" }>
    ).submodules.map(({ path, gitlink, head, state }) => ({
      path,
      gitlink,
      head,
      state,
    }));
  };
  const expand = (workspaceId: string, childPath = "deps/lib") =>
    executeWorkspaceSubmodules(access, workspaceId, {
      kind: "expand",
      path: childPath,
    });
  const row = (head: string | null, state: string) => [
    { path: "deps/lib", gitlink: pinned, head, state },
  ];

  // Direct: 記録どおり → 版違い → 手動の展開で記録の版へそろう。
  assert.deepEqual(states("direct"), row(pinned, "expanded"));
  childGit(directChild, "checkout", "--detach", "--quiet", newer);
  assert.deepEqual(states("direct"), row(newer, "different"));
  fs.writeFileSync(path.join(directChild, "pinned.txt"), "dirty\n");
  assert.deepEqual(expand("direct"), {
    status: "blocked",
    reason: "workspace_submodule_changed",
  });
  assert.equal(childGit(directChild, "rev-parse", "HEAD"), newer);
  childGit(directChild, "checkout", "--quiet", "--", "pinned.txt");
  assert.deepEqual(expand("direct"), { status: "completed", path: "deps/lib" });
  assert.deepEqual(states("direct"), row(pinned, "expanded"));
  // 未展開の子は手元のコピーから展開する。親のインデックスは変えない。
  git("submodule", "deinit", "--force", "--quiet", "--", "deps/lib");
  assert.deepEqual(states("direct"), row(null, "unexpanded"));
  const index = fs.readFileSync(path.join(root, ".git", "index"));
  assert.deepEqual(expand("direct"), { status: "completed", path: "deps/lib" });
  assert.deepEqual(states("direct"), row(pinned, "expanded"));
  assert.deepEqual(fs.readFileSync(path.join(root, ".git", "index")), index);

  // Isolation: 作成時に手元から展開し、版違いを同じ操作でそろえる。
  const workspaceId = randomUUID();
  const created = executeWorkspaceRegistrationMutation(access, workspaceId, {
    kind: "create",
    fields: { ...input, baseCommit: git("rev-parse", "HEAD") },
  });
  assert.equal(created.status, "created", JSON.stringify(created));
  const isolationChild = path.join(
    root,
    workspaceWorktreeTarget(workspaceId).relativePath,
    "deps",
    "lib",
  );
  assert.deepEqual(states(workspaceId), row(pinned, "expanded"));
  // Isolationの子は記録された版だけを持つ。子の中でコミットして版違いを作る。
  fs.writeFileSync(path.join(isolationChild, "pinned.txt"), "isolation\n");
  childGit(isolationChild, "commit", "--quiet", "-am", "Isolation child");
  const isolated = childGit(isolationChild, "rev-parse", "HEAD");
  assert.deepEqual(states(workspaceId), row(isolated, "different"));
  assert.deepEqual(expand(workspaceId), {
    status: "completed",
    path: "deps/lib",
  });
  assert.deepEqual(states(workspaceId), row(pinned, "expanded"));

  // 入力不正・存在しない子・読取り権限の喪失は、両方で同じ理由を返す。
  for (const id of ["direct", workspaceId]) {
    assert.deepEqual(expand(id, "../outside"), {
      status: "blocked",
      reason: "workspace_submodule_invalid_input",
    });
    assert.deepEqual(expand(id, "deps/none"), { status: "missing" });
    readable = false;
    assert.deepEqual(executeWorkspaceSubmodules(access, id, { kind: "list" }), {
      status: "blocked",
      reason: "workspace_submodule_not_authorized",
    });
    readable = true;
  }
});

/** 作業領域の排他と共有Git登録の排他を、実Gitの書込み直前で確認する。 @trace PRL-IT-013 */
test("作成・破棄は対象だけを占有し、別の作業領域は共有Git登録だけで競合する", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-registration-scope-",
  );
  const [workspaceId, peer, waiting] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const access = {
    root: authority.root,
    principalId: authority.principalId,
    authorizeWorkWrite: authority.revalidate,
  };
  const create = (id: string) =>
    executeWorkspaceRegistrationMutation(access, id, {
      kind: "create",
      fields: input,
    });
  const rename = (id: string, name: string) =>
    executeWorkspaceRegistrationMutation(access, id, {
      kind: "update",
      fields: { name },
    });
  const discard = (id: string) =>
    executeWorkspaceRegistrationMutation(access, id, {
      kind: "delete",
      fields: {},
    });
  const lockDirectory = path.join(root, ".crdd", "lock");
  const targetDirectory = (id: string) =>
    path.join(root, path.dirname(workspaceWorktreeTarget(id).relativePath));
  const lockNames = () => fs.readdirSync(lockDirectory).sort();
  assert.deepEqual(create(peer), { status: "created", workspaceId: peer });
  const peerQueue = path.join(targetDirectory(peer), "queue.json");
  const queueBytes = fs.readFileSync(peerQueue);
  const before = lockNames();
  const stages: string[] = [];
  const spawn = childProcess.spawnSync;
  const probe = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const argv = args[1];
      if (Array.isArray(argv) && argv.includes("worktree")) {
        const step = argv.includes("add")
          ? "add"
          : argv.includes("remove")
            ? "remove"
            : null;
        if (step) {
          assert.ok(
            argv.includes(path.join(targetDirectory(workspaceId), "worktree")),
          );
          stages.push(step);
          const during = lockNames();
          assert.equal(
            during.filter((name) =>
              name.startsWith("execution-model.dispatch."),
            ).length,
            1,
          );
          assert.equal(
            during.filter((name) =>
              name.startsWith("execution-model.workspace-registration."),
            ).length,
            1,
          );
          assert.equal(
            during.some(
              (name) =>
                name === "execution-model.state.lock" ||
                name.startsWith("coordinator.lease."),
            ),
            false,
          );
          assert.deepEqual(rename(workspaceId, "同一対象"), {
            status: "blocked",
            reason: "workspace_busy",
          });
          const name =
            step === "add" ? "別の作業領域：作成中" : "別の作業領域：破棄中";
          assert.deepEqual(rename(peer, name), {
            status: "renamed",
            workspace: { workspaceId: peer, name },
          });
          assert.deepEqual(create(waiting), {
            status: "blocked",
            reason: "lock_contended",
          });
          assert.equal(fs.existsSync(targetDirectory(waiting)), false);
          assert.deepEqual(lockNames(), during);
        }
      }
      return spawn(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    assert.deepEqual(create(workspaceId), { status: "created", workspaceId });
    assert.deepEqual(lockNames(), before);
    assert.deepEqual(discard(workspaceId), {
      status: "discarded",
      workspaceId,
    });
    assert.deepEqual(lockNames(), before);
  } finally {
    probe.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(stages, ["add", "remove"]);
  assert.equal(fs.existsSync(targetDirectory(workspaceId)), false);
  assert.deepEqual(fs.readFileSync(peerQueue), queueBytes);
  assert.equal(git("rev-parse", "HEAD"), input.baseCommit);
  assert.equal(
    git("rev-parse", `refs/heads/${workspaceWorktreeTarget(peer).branch}`),
    input.baseCommit,
  );
  assert.deepEqual(create(waiting), {
    status: "created",
    workspaceId: waiting,
  });
});

/** 選択したブランチの確定版だけを作業領域へ展開する。 @trace PRL-IT-013 */
test("作業領域の登録は選択したブランチだけを使い、正本のステージと未コミット変更を保つ", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-create-selected-",
  );
  const source = path.join(root, "source.txt");
  const untracked = path.join(root, "untracked.txt");
  const commit = (title: string) =>
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "-qm",
      title,
    );
  fs.writeFileSync(source, "base\n");
  git("add", "--", "source.txt");
  commit("base content");
  const direct = git("rev-parse", "HEAD");
  git("switch", "-qc", "other");
  fs.writeFileSync(source, "selected\n");
  git("add", "--", "source.txt");
  commit("selected content");
  const selected = git("rev-parse", "HEAD");
  git("switch", "-q", input.baseBranch);
  fs.writeFileSync(source, "staged\n");
  git("add", "--", "source.txt");
  fs.writeFileSync(source, "unstaged\n");
  fs.writeFileSync(untracked, "untracked\n");
  const index = path.join(root, ".git", "index");
  const previousIndex = fs.readFileSync(index);
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const access = {
    root: authority.root,
    principalId: authority.principalId,
    authorizeWorkWrite: authority.revalidate,
  };
  const create = (fields: {
    baseCommit: string;
    acceptUncommittedChangesExcluded?: boolean;
  }) =>
    executeWorkspaceRegistrationMutation(access, workspaceId, {
      kind: "create",
      fields: { name: input.name, baseBranch: "other", ...fields },
    });
  const tree = path.join(root, target.relativePath);
  assert.deepEqual(
    executeWorkspaceRegistrationMutation(access, "../invalid", {
      kind: "create",
      fields: input,
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.deepEqual(create({ baseCommit: direct }), {
    status: "blocked",
    reason: "workspace_creation_branch_head_changed",
  });
  assert.deepEqual(create({ baseCommit: selected }), {
    status: "blocked",
    reason: "workspace_creation_confirmation_required",
  });
  const accepted = {
    baseCommit: selected,
    acceptUncommittedChangesExcluded: true,
  };
  git("branch", "selected-source", selected);
  git("symbolic-ref", "refs/heads/other", "refs/heads/selected-source");
  assert.deepEqual(create(accepted), {
    status: "blocked",
    reason: "workspace_creation_branch_head_changed",
  });
  git("update-ref", "--no-deref", "refs/heads/other", selected);

  const spawn = childProcess.spawnSync;
  let warningObserved = false;
  const statusFailure = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const argv = args[1];
      const result = spawn(...args);
      if (Array.isArray(argv) && argv.includes("--untracked-files=normal")) {
        warningObserved = true;
        return {
          ...result,
          stdout: Buffer.alloc(0),
          stderr: Buffer.from("warning: unavailable fixture directory\n"),
        };
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  const unavailable = {
    status: "unconfirmed",
    reason: "workspace_unavailable",
    workspaceId,
  };
  try {
    assert.deepEqual(create(accepted), unavailable);
    assert.equal(warningObserved, true);
  } finally {
    statusFailure.mock.restore();
    syncBuiltinESMExports();
  }
  git("config", "filter.fixture.smudge", "unused-fixture-filter");
  try {
    assert.deepEqual(create(accepted), unavailable);
  } finally {
    git("config", "--unset", "filter.fixture.smudge");
  }
  assert.equal(fs.existsSync(path.dirname(tree)), false);
  assert.throws(() =>
    git("show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`),
  );
  assert.deepEqual(create(accepted), {
    status: "created",
    workspaceId,
  });
  assert.equal(git("rev-parse", "HEAD"), direct);
  assert.equal(fixtureGit(tree, ["rev-parse", "HEAD"]), selected);
  assert.equal(
    fs.readFileSync(path.join(tree, "source.txt"), "utf8").trim(),
    "selected",
  );
  assert.equal(fs.existsSync(path.join(tree, "untracked.txt")), false);
  assert.deepEqual(fs.readFileSync(index), previousIndex);
  assert.equal(fs.readFileSync(source, "utf8"), "unstaged\n");
  assert.equal(fs.readFileSync(untracked, "utf8"), "untracked\n");
});

/** 認可が失効すれば破棄中の印を公開せず、元のGit資源にも処置を発行しない。 @trace PRL-IT-013 */
test("分割保存のWorkspace破棄はGit観測中に認可を失うと変更しない", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-discard-revoked-",
  );
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const tree = path.join(root, target.relativePath);
  const parent = path.dirname(tree);
  assert.equal(
    createWorkspace(root, { ...input, workspaceId }, authority.revalidate)
      .status,
    "completed",
  );
  const files = ["workspace.json", "queue.json"].map((name) =>
    path.join(parent, name),
  );
  const original = files.map((file) => fs.readFileSync(file));
  const originalLocks = fs.readdirSync(path.join(root, ".crdd", "lock")).sort();
  const head = git("rev-parse", "HEAD");
  let authorized = true;
  let observed = false;
  const spawn = childProcess.spawnSync;
  const revoke = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const argv = args[1];
      if (Array.isArray(argv)) {
        assert.equal(
          argv.includes("remove") || argv.includes("update-ref"),
          false,
        );
        if (argv.includes("worktree") && argv.includes("list")) {
          const result = spawn(...args);
          observed = true;
          authorized = false;
          return result;
        }
      }
      return spawn(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    assert.deepEqual(
      executeWorkspaceRegistrationMutation(
        {
          root: authority.root,
          principalId: authority.principalId,
          authorizeWorkWrite: () => authorized,
        },
        workspaceId,
        { kind: "delete", fields: {} },
      ),
      {
        status: "unconfirmed",
        reason: "workspace_unavailable",
      },
    );
  } finally {
    revoke.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(observed, true);
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    original,
  );
  assert.deepEqual(fs.readdirSync(parent).sort(), [
    "queue.json",
    "workspace.json",
    "worktree",
  ]);
  assert.deepEqual(
    fs.readdirSync(path.join(root, ".crdd", "lock")).sort(),
    originalLocks,
  );
  assert.equal(fixtureGit(tree, ["rev-parse", "HEAD"]), input.baseCommit);
  assert.equal(
    git("rev-parse", `refs/heads/${target.branch}`),
    input.baseCommit,
  );
  assert.equal(git("rev-parse", "HEAD"), head);
});

/** 複数の排他を解放できなくても、正式登録せず元の両世代を保持する。 @trace PRL-IT-013 */
test("Workspace作成後にGit登録と実行枠の解放がともに不明なら元の両ロックを保つ", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-create-release-",
  );
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const tree = path.join(root, target.relativePath);
  const lockDirectory = path.join(root, ".crdd", "lock");
  const failed = new Map<string, { file: string; generation: string }>();
  const remove = fs.rmSync;
  const releaseFault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === lockDirectory &&
        fs.existsSync(tree)
      ) {
        const scope =
          /^(?:execution-model\.)(workspace-registration|dispatch)\./u.exec(
            path.basename(args[0]),
          )?.[1];
        if (scope) {
          assert.equal(failed.has(scope), false);
          failed.set(scope, {
            file: args[0],
            generation: lockGeneration(args[0]),
          });
          throw Error("fixture_workspace_release_failed");
        }
      }
      return remove(...args);
    },
  );
  const result = (() => {
    try {
      return executeWorkspaceRegistrationMutation(
        {
          root: authority.root,
          principalId: authority.principalId,
          authorizeWorkWrite: authority.revalidate,
        },
        workspaceId,
        { kind: "create", fields: input },
      );
    } finally {
      releaseFault.mock.restore();
    }
  })();
  assert.deepEqual(result, {
    status: "unconfirmed",
    reason: "workspace_unavailable",
    workspaceId,
  });
  assert.deepEqual([...failed.keys()], ["workspace-registration", "dispatch"]);
  for (const { file, generation } of failed.values())
    assert.equal(lockGeneration(file), generation);
  assert.equal(
    git("rev-parse", `refs/heads/${target.branch}`),
    input.baseCommit,
  );
  const queue = path.join(path.dirname(tree), "queue.json");
  const registration = listAuthorizedWorkspaces(authority, { limit: 20 });
  assert.equal(registration.status, "available");
  assert.deepEqual(registration.value, {
    workspaces: [{ workspaceId: "direct", name: "Direct" }],
    continuation: null,
  });
  assert.equal(fs.existsSync(queue), false);
});

/** Git観測中に既存の作成排他を失っても、Worktree作成を発行しない。 @trace PRL-IT-013 */
test("Workspaceの名前確定後に登録ロックを失うとGit作成とQueue公開を行わない", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-create-lock-loss-",
  );
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const tree = path.join(root, target.relativePath);
  const metadata = path.join(path.dirname(tree), "workspace.json");
  const locks = path.join(root, ".crdd", "lock");
  let lostLock: string | undefined;
  let gitWrites = 0;
  const spawn = childProcess.spawnSync;
  const lose = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const argv = args[1];
      if (
        Array.isArray(argv) &&
        argv.includes("worktree") &&
        argv.includes("add")
      )
        gitWrites++;
      const result = spawn(...args);
      if (
        lostLock === undefined &&
        Array.isArray(argv) &&
        argv.includes("worktree") &&
        argv.includes("list") &&
        fs.existsSync(metadata)
      ) {
        const name = fs
          .readdirSync(locks)
          .find((file) =>
            file.startsWith("execution-model.workspace-registration."),
          );
        assert.ok(name);
        const lock = path.join(locks, name);
        assert.ok(lockGeneration(lock));
        lostLock = lock;
        fs.unlinkSync(lock);
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  try {
    const result = executeWorkspaceRegistrationMutation(
      {
        root: authority.root,
        principalId: authority.principalId,
        authorizeWorkWrite: authority.revalidate,
      },
      workspaceId,
      { kind: "create", fields: input },
    );
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "workspace_unavailable");
    assert.ok(lostLock, "registration loss did not reach the Git read");
    assert.equal(fs.existsSync(lostLock), false);
  } finally {
    lose.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(gitWrites, 0);
  assert.deepEqual(fs.readdirSync(path.dirname(tree)), ["workspace.json"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(metadata, "utf8")), {
    name: input.name,
  });
  assert.throws(() =>
    git("show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`),
  );
});

/** 初回の保存を準備できても短期ロックの解放が不明ならIsolationを発行しない。 @trace PRL-IT-013 */
test("初回準備のロック解放が不明ならWorkspaceのGit作成を発行しない", async (t) => {
  for (const mode of ["recorded", "not_written"] as const)
    await t.test(mode, (t) => {
      const { root, git, authority, input } = splitWorkspaceFixture(
        t,
        "work-create-first-release-",
        false,
      );
      const workspaceId = randomUUID();
      const target = workspaceWorktreeTarget(workspaceId);
      const tree = path.join(root, target.relativePath);
      const initLock = path.join(
        root,
        ".crdd",
        "lock",
        "execution-model.state.lock",
      );
      let failedReleases = 0;
      let generation: string | undefined;
      let failedWrites = 0;
      let gitWrites = 0;
      const recoveries = path.join(root, ".crdd", "recovery");
      const remove = fs.rmSync;
      const open = fs.openSync;
      const spawn = childProcess.spawnSync;
      const releaseFault = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] === initLock) {
            failedReleases++;
            generation = JSON.parse(
              fs.readFileSync(initLock, "utf8"),
            ).generation;
            throw Error("fixture_initialization_lock_release_unconfirmed");
          }
          return remove(...args);
        },
      );
      const saveFault = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const file = args[0];
          if (
            mode === "not_written" &&
            typeof file === "string" &&
            path.dirname(file) === recoveries &&
            path.basename(file).startsWith("work-write.") &&
            args[1] === "wx"
          ) {
            failedWrites++;
            throw Error("fixture_initialization_recovery_not_written");
          }
          return open(...args);
        },
      );
      const gitCommands = t.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          const argv = args[1];
          if (
            Array.isArray(argv) &&
            argv.includes("worktree") &&
            argv.includes("add")
          )
            gitWrites++;
          return spawn(...args);
        },
      );
      syncBuiltinESMExports();
      try {
        const result = executeWorkspaceRegistrationMutation(
          {
            root: authority.root,
            principalId: authority.principalId,
            authorizeWorkWrite: authority.revalidate,
          },
          workspaceId,
          { kind: "create", fields: input },
        );
        assert.equal(result.status, "unconfirmed");
        assert.equal(result.reason, "workspace_unavailable");
        if (mode === "recorded") {
          assert.ok(typeof result.recoveryId === "string");
          assert.equal(
            readWorkWriteRecovery(
              prepareFixtureRecovery(root),
              result.recoveryId,
            ).status,
            "recorded",
          );
        } else {
          assert.ok(failedWrites > 0);
          assert.deepEqual(fs.readdirSync(recoveries), []);
          assert.equal(result.recoveryId, undefined);
        }
      } finally {
        releaseFault.mock.restore();
        saveFault.mock.restore();
        gitCommands.mock.restore();
        syncBuiltinESMExports();
      }
      assert.equal(failedReleases, 1);
      assert.equal(gitWrites, 0);
      assert.ok(generation);
      assert.equal(
        JSON.parse(fs.readFileSync(initLock, "utf8")).generation,
        generation,
      );
      assert.equal(fs.existsSync(path.dirname(tree)), false);
      assert.throws(() =>
        git("show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`),
      );
    });
});

/** 作業ツリーと専用ブランチの各書込みは同じ排他の所有が続く場合だけ発行する。 @trace PRL-IT-013 */
test("Workspace破棄のGit書込み直前に登録ロックを失うと残った対象を保全する", async (t) => {
  for (const point of ["before-remove", "after-remove"] as const)
    await t.test(point, (t) => {
      const { root, git, authority, input } = splitWorkspaceFixture(
        t,
        "work-discard-lock-loss-",
      );
      const workspaceId = randomUUID();
      const target = workspaceWorktreeTarget(workspaceId);
      const tree = path.join(root, target.relativePath);
      const parent = path.dirname(tree);
      const metadata = path.join(parent, "workspace.json");
      const locks = path.join(root, ".crdd", "lock");
      assert.equal(
        createWorkspace(root, { ...input, workspaceId }, authority.revalidate)
          .status,
        "completed",
      );
      const queue = fs.readFileSync(path.join(parent, "queue.json"));
      const access = {
        root: authority.root,
        principalId: authority.principalId,
        authorizeWorkWrite: authority.revalidate,
      };
      const discard = () =>
        executeWorkspaceRegistrationMutation(access, workspaceId, {
          kind: "delete",
          fields: {},
        });
      const spawn = childProcess.spawnSync;
      let lostLock: string | undefined;
      let removeCalls = 0;
      let branchDeletionCalls = 0;
      const lose = t.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          const argv = args[1];
          const command = Array.isArray(argv) && argv.includes("worktree");
          const removing = command && argv.includes("remove");
          if (removing) removeCalls++;
          if (
            Array.isArray(argv) &&
            argv.includes("update-ref") &&
            argv.includes("-d")
          )
            branchDeletionCalls++;
          const result = spawn(...args);
          if (
            lostLock === undefined &&
            command &&
            (point === "after-remove"
              ? removing && result.status === 0
              : argv.includes("list") &&
                JSON.parse(fs.readFileSync(metadata, "utf8")).deleting === true)
          ) {
            const file = fs
              .readdirSync(locks)
              .find((name) =>
                name.startsWith("execution-model.workspace-registration."),
              );
            assert.ok(file);
            const lock = path.join(locks, file);
            assert.ok(lockGeneration(lock));
            lostLock = lock;
            fs.unlinkSync(lock);
          }
          return result;
        },
      );
      syncBuiltinESMExports();
      try {
        const result = discard();
        assert.equal(result.status, "unconfirmed");
        assert.equal(result.reason, "workspace_unavailable");
        assert.ok(
          lostLock,
          "registration loss did not reach the requested Git boundary",
        );
        assert.equal(fs.existsSync(lostLock), false);
      } finally {
        lose.mock.restore();
        syncBuiltinESMExports();
      }
      assert.equal(removeCalls, point === "after-remove" ? 1 : 0);
      assert.equal(branchDeletionCalls, 0);
      assert.equal(fs.existsSync(tree), point === "before-remove");
      assert.deepEqual(JSON.parse(fs.readFileSync(metadata, "utf8")), {
        name: input.name,
        deleting: true,
      });
      assert.deepEqual(fs.readFileSync(path.join(parent, "queue.json")), queue);
      assert.equal(
        git("rev-parse", `refs/heads/${target.branch}`),
        input.baseCommit,
      );
      assert.deepEqual(discard(), { status: "discarded", workspaceId });
      assert.equal(fs.existsSync(parent), false);
      assert.throws(() =>
        git("show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`),
      );
      assert.equal(git("rev-parse", "HEAD"), input.baseCommit);
    });
});

/** 表示名・Git登録・Queue公開の確定順と、発行しなかった場合の処置。 @trace RFD-IT-013 */
test("独立作業領域は名前を確定してからGitを作り、途中の名前だけなら同じ破棄で片付ける", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-name-before-git-",
  );
  for (const mode of [
    "open",
    "rename",
    "revoked",
    "ready",
    "ref_exists",
  ] as const) {
    const id = randomUUID();
    const target = workspaceWorktreeTarget(id);
    const directory = path.join(root, path.dirname(target.relativePath));
    const nameFile = path.join(directory, "workspace.json");
    const queueFile = path.join(directory, "queue.json");
    const ref = `refs/heads/${target.branch}`;
    if (mode === "ref_exists") git("update-ref", ref, input.baseCommit);
    let allowed = true;
    let gitAdds = 0;
    const spawn = childProcess.spawnSync;
    const observeGit = t.mock.method(
      childProcess,
      "spawnSync",
      (...args: Parameters<typeof spawn>) => {
        const argv = args[1];
        if (Array.isArray(argv)) {
          const worktree = argv.indexOf("worktree");
          if (worktree !== -1 && argv[worktree + 1] === "add") {
            gitAdds++;
            assert.deepEqual(JSON.parse(fs.readFileSync(nameFile, "utf8")), {
              name: input.name,
            });
            assert.equal(fs.existsSync(queueFile), false);
          }
        }
        return spawn(...args);
      },
    );
    syncBuiltinESMExports();
    const open = fs.openSync;
    const rename = fs.renameSync;
    const nameOpen = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (
          mode === "open" &&
          String(args[0]) === `${nameFile}.pending` &&
          args[1] === "wx"
        )
          throw Error("fixture_name_open_failed");
        return open(...args);
      },
    );
    const nameRename = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof rename>) => {
        if (
          String(args[0]) !== `${nameFile}.pending` ||
          String(args[1]) !== nameFile
        )
          return rename(...args);
        if (mode === "rename") throw Error("fixture_name_rename_failed");
        rename(...args);
        if (mode === "revoked") allowed = false;
      },
    );
    const result = (() => {
      try {
        return createWorkspace(
          root,
          { ...input, workspaceId: id },
          () => allowed,
        );
      } finally {
        nameRename.mock.restore();
        nameOpen.mock.restore();
        observeGit.mock.restore();
        syncBuiltinESMExports();
      }
    })();
    assert.equal(gitAdds, mode === "ready" ? 1 : 0, mode);
    if (mode === "ready") {
      assert.equal(result.status, "completed");
      assert.equal(result.value.status, "observed");
      assert.equal(result.value.git.status, "completed");
      assert.deepEqual(JSON.parse(fs.readFileSync(queueFile, "utf8")), []);
    } else if (mode === "ref_exists") {
      assert.equal(result.status, "completed");
      assert.equal(result.value.status, "observed");
      assert.equal(result.value.git.status, "blocked");
      assert.equal(result.value.git.effectIssued, false);
      assert.equal(fs.existsSync(directory), false);
      assert.equal(git("rev-parse", ref), input.baseCommit);
      git("update-ref", "-d", ref);
      continue;
    } else {
      assert.equal(result.status, "unconfirmed", mode);
      assert.equal(fs.existsSync(nameFile), mode === "revoked");
      assert.equal(fs.existsSync(`${nameFile}.pending`), mode === "rename");
      assert.equal(fs.existsSync(queueFile), false);
      assert.equal(fs.existsSync(path.join(root, target.relativePath)), false);
      if (mode === "revoked") {
        const original = fs.readFileSync(nameFile);
        const moved = path.join(root, `verification-original-${id}.json`);
        const spawn = childProcess.spawnSync;
        let reads = 0;
        const sameNameReplacement = t.mock.method(
          childProcess,
          "spawnSync",
          (...args: Parameters<typeof spawn>) => {
            const observed = spawn(...args);
            const argv = args[1];
            if (
              Array.isArray(argv) &&
              argv.includes("symbolic-ref") &&
              argv.includes(ref) &&
              ++reads === 2
            ) {
              fs.renameSync(nameFile, moved);
              fs.writeFileSync(nameFile, original, { flag: "wx" });
            }
            return observed;
          },
        );
        syncBuiltinESMExports();
        try {
          assert.equal(
            deleteWorkspace(root, id, authority.revalidate).status,
            "unconfirmed",
          );
        } finally {
          sameNameReplacement.mock.restore();
          syncBuiltinESMExports();
        }
        assert.equal(reads, 2);
        assert.deepEqual(fs.readFileSync(nameFile), original);
        assert.deepEqual(fs.readFileSync(moved), original);
        fs.unlinkSync(nameFile);
        fs.renameSync(moved, nameFile);
      } else if (mode === "rename") {
        const pending = fs.readFileSync(`${nameFile}.pending`);
        git("update-ref", ref, input.baseCommit);
        assert.deepEqual(deleteWorkspace(root, id, authority.revalidate), {
          status: "completed",
          value: { status: "blocked", reason: "worktree_target_mismatch" },
        });
        assert.equal(git("rev-parse", ref), input.baseCommit);
        assert.deepEqual(fs.readFileSync(`${nameFile}.pending`), pending);
        git("update-ref", "-d", ref);
      }
    }
    const discarded = deleteWorkspace(root, id, authority.revalidate);
    assert.equal(discarded.status, "completed", mode);
    assert.equal(discarded.value.status, "observed");
    assert.equal(discarded.value.git.status, "completed");
    assert.equal(fs.existsSync(directory), false);
  }
  assert.equal(git("rev-parse", "HEAD"), input.baseCommit);
});

/** Queue公開前に止まった登録は、元のIDへの破棄で処置する。 @trace RFD-IT-013 */
test("作成途中の独立作業領域は対象を確認できた場合だけ別プロセスから破棄する", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-discard-incomplete-",
  );
  const workspaceModule = new URL(
    "../../src/service/workspace.ts",
    import.meta.url,
  );
  for (const [suffix, failedStep] of [
    ["002", "open"],
    ["019", "rename"],
  ] as const) {
    const broken = `12345678-0000-4000-8000-000000000${suffix}`;
    const brokenTarget = workspaceWorktreeTarget(broken);
    const brokenParent = path.join(
      root,
      path.dirname(brokenTarget.relativePath),
    );
    const brokenQueue = path.join(brokenParent, "queue.json");
    const open = fs.openSync;
    const renameRecord = fs.renameSync;
    const fault =
      failedStep === "open"
        ? t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
            if (
              String(args[0]) === `${brokenQueue}.pending` &&
              args[1] === "wx"
            )
              throw Error("fixture_queue_publication_failed");
            return open(...args);
          })
        : t.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof renameRecord>) => {
              if (
                String(args[0]) === `${brokenQueue}.pending` &&
                String(args[1]) === brokenQueue
              )
                throw Error("fixture_queue_publication_failed");
              return renameRecord(...args);
            },
          );
    try {
      assert.deepEqual(
        createWorkspace(
          root,
          { ...input, workspaceId: broken },
          authority.revalidate,
        ),
        { status: "unconfirmed", started: true },
      );
    } finally {
      fault.mock.restore();
    }
    assert.equal(
      git("rev-parse", `refs/heads/${brokenTarget.branch}`),
      input.baseCommit,
    );
    assert.equal(fs.existsSync(brokenQueue), false);
    assert.equal(
      fs.existsSync(`${brokenQueue}.pending`),
      failedStep === "rename",
    );
    assert.deepEqual(
      createWorkspace(
        root,
        { ...input, workspaceId: broken },
        authority.revalidate,
      ),
      {
        status: "completed",
        value: { status: "blocked", reason: "workspace_exists" },
      },
    );
    const blockedByOtherMaterial = path.join(brokenParent, "not-owned.txt");
    fs.writeFileSync(blockedByOtherMaterial, "retained\n", { flag: "wx" });
    assert.deepEqual(deleteWorkspace(root, broken, authority.revalidate), {
      status: "completed",
      value: { status: "blocked", reason: "workspace_materials_retained" },
    });
    assert.equal(fs.readFileSync(blockedByOtherMaterial, "utf8"), "retained\n");
    assert.equal(
      git("rev-parse", `refs/heads/${brokenTarget.branch}`),
      input.baseCommit,
    );
    fs.unlinkSync(blockedByOtherMaterial);
    if (failedStep === "rename") {
      const spawn = childProcess.spawnSync;
      let newQueuePublished = false;
      let removals = 0;
      const publishDuringObservation = t.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          const argv = args[1];
          if (Array.isArray(argv)) {
            const worktree = argv.indexOf("worktree");
            if (
              (worktree !== -1 && argv[worktree + 1] === "remove") ||
              (argv.includes("update-ref") && argv.includes("-d"))
            )
              removals++;
            if (
              !newQueuePublished &&
              worktree !== -1 &&
              argv[worktree + 1] === "list"
            ) {
              fs.writeFileSync(brokenQueue, "[]\n", { flag: "wx" });
              newQueuePublished = true;
            }
          }
          return spawn(...args);
        },
      );
      syncBuiltinESMExports();
      try {
        assert.equal(
          deleteWorkspace(root, broken, authority.revalidate).status,
          "unconfirmed",
        );
      } finally {
        publishDuringObservation.mock.restore();
        syncBuiltinESMExports();
      }
      assert.equal(newQueuePublished, true);
      assert.equal(removals, 0);
      assert.equal(fs.readFileSync(brokenQueue, "utf8"), "[]\n");
      assert.deepEqual(
        JSON.parse(
          fs.readFileSync(path.join(brokenParent, "workspace.json"), "utf8"),
        ),
        { name: input.name },
      );
      fs.unlinkSync(brokenQueue);
      const brokenTree = path.join(root, brokenTarget.relativePath);
      git("worktree", "remove", "--force", brokenTree);
      assert.deepEqual(deleteWorkspace(root, broken, authority.revalidate), {
        status: "completed",
        value: { status: "blocked", reason: "worktree_target_mismatch" },
      });
      assert.equal(
        git("rev-parse", `refs/heads/${brokenTarget.branch}`),
        input.baseCommit,
      );
      git("worktree", "add", brokenTree, brokenTarget.branch);
    } else {
      const tree = path.join(root, brokenTarget.relativePath);
      const ref = `refs/heads/${brokenTarget.branch}`;
      const nameFile = path.join(brokenParent, "workspace.json");
      git("worktree", "remove", "--force", tree);
      for (const revoke of [false, true]) {
        git("update-ref", "-d", ref);
        const spawn = childProcess.spawnSync;
        let replacementAppeared = false;
        const changeAfterObservation = t.mock.method(
          childProcess,
          "spawnSync",
          (...args: Parameters<typeof spawn>) => {
            const observed = spawn(...args);
            const argv = args[1];
            if (
              !replacementAppeared &&
              Array.isArray(argv) &&
              argv.includes("symbolic-ref") &&
              argv.includes(ref)
            ) {
              replacementAppeared = true;
              git("update-ref", ref, input.baseCommit);
            }
            return observed;
          },
        );
        syncBuiltinESMExports();
        try {
          const changed = deleteWorkspace(
            root,
            broken,
            () => !revoke || !replacementAppeared,
          );
          if (revoke) assert.equal(changed.status, "unconfirmed");
          else {
            assert.equal(changed.status, "completed");
            assert.equal(changed.value.status, "observed");
            assert.equal(changed.value.git.status, "blocked");
            assert.equal(changed.value.git.reason, "worktree_target_mismatch");
            assert.equal(changed.value.git.effectIssued, false);
          }
        } finally {
          changeAfterObservation.mock.restore();
          syncBuiltinESMExports();
        }
        assert.equal(replacementAppeared, true);
        assert.deepEqual(JSON.parse(fs.readFileSync(nameFile, "utf8")), {
          name: input.name,
        });
        assert.deepEqual(deleteWorkspace(root, broken, authority.revalidate), {
          status: "completed",
          value: { status: "blocked", reason: "worktree_target_mismatch" },
        });
        assert.equal(git("rev-parse", ref), input.baseCommit);
        assert.equal(fs.existsSync(tree), false);
      }
      git("worktree", "add", tree, brokenTarget.branch);
    }
    const child = execFileSync(
      process.execPath,
      [
        "-e",
        `import(${JSON.stringify(workspaceModule.href)}).then(({executeWorkspaceRegistrationMutation})=>process.stdout.write(JSON.stringify(executeWorkspaceRegistrationMutation({root:{directory:process.argv[1]},principalId:'workspace-reentry-fixture',authorizeWorkWrite:()=>true}, process.argv[2], {kind:'delete',fields:{}}))));`,
        root,
        broken,
      ],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    assert.deepEqual(JSON.parse(child), {
      status: "discarded",
      workspaceId: broken,
    });
    assert.equal(fs.existsSync(brokenParent), false);
    const ref = childProcess.spawnSync(
      "git",
      ["show-ref", "--exists", `refs/heads/${brokenTarget.branch}`],
      { cwd: root, windowsHide: true },
    );
    assert.equal(ref.status, 2);
    assert.equal(git("rev-parse", "HEAD"), input.baseCommit);
  }
});

test("分割保存のIsolation作成はGit確定後にだけ専用Queueを公開する", async (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "work-create-isolation-",
  );
  const open = fs.openSync;
  const id = "12345678-0000-4000-8000-000000000001";
  const target = workspaceWorktreeTarget(id);
  const queue = path.join(
    root,
    path.dirname(target.relativePath),
    "queue.json",
  );
  let permissionChecks = 0;
  assert.deepEqual(
    executeWorkspaceRegistrationMutation(
      {
        root: { directory: root },
        principalId: "operator",
        authorizeWorkWrite: () => ++permissionChecks < 3,
      },
      id,
      { kind: "create", fields: input },
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.equal(fs.existsSync(path.dirname(queue)), false);
  assert.throws(() =>
    git("rev-parse", "--verify", `refs/heads/${target.branch}`),
  );
  const created = createWorkspace(
    root,
    { ...input, workspaceId: id },
    authority.revalidate,
  );
  assert.equal(created.status, "completed");
  assert.equal(created.value.status, "observed");
  assert.equal(created.value.git.status, "completed");
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(path.join(path.dirname(queue), "workspace.json"), "utf8"),
    ),
    { name: input.name },
  );
  assert.equal(
    git("rev-parse", `refs/heads/${target.branch}`),
    input.baseCommit,
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  const task = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "task",
      title: "作成済みWorkspaceで動くTask",
      objectiveId: null,
      definition: {
        instruction: "有限の試験",
        acceptanceCriteria: ["完了"],
        allowedPaths: ["example.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(task.status, "created");
  const admittedInput = {
    requester: { kind: "local", principalId: authority.principalId },
    kind: "task",
    taskId: task.id,
    workspaceId: id,
  } as const;
  const rename = fs.renameSync;
  let racingDiscard: ReturnType<typeof deleteWorkspace> | undefined;
  const beforeQueue = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (String(args[1]) !== queue) return rename(...args);
      racingDiscard = deleteWorkspace(root, id, authority.revalidate);
      throw Error("fixture_admission_queue_unconfirmed");
    },
  );
  const accepted = (() => {
    try {
      return admitAuthorizedWorkAttempt(authority, admittedInput, () => true);
    } finally {
      beforeQueue.mock.restore();
    }
  })();
  assert.equal(accepted.status, "unconfirmed");
  assert.deepEqual(racingDiscard, {
    status: "completed",
    value: { status: "blocked", reason: "lock_contended" },
  });
  assert.equal(fs.existsSync(path.join(root, target.relativePath)), true);
  assert.ok("attemptId" in accepted);
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  fs.unlinkSync(`${queue}.pending`);
  assert.deepEqual(deleteWorkspace(root, id, authority.revalidate), {
    status: "completed",
    value: { status: "blocked", reason: "workspace_busy" },
  });
  // 単発Taskの再受付は撤去済み。受付の確定が不明な試行は取り消し、新しい試行で開始し直す。
  assert.deepEqual(
    admitAuthorizedWorkAttempt(authority, admittedInput, () => true),
    { status: "blocked", reason: "task_in_use" },
  );
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(authority, {
      taskId: task.id,
      attemptId: accepted.attemptId,
      workspaceId: id,
    }),
    { status: "cancelled", taskId: task.id, attemptId: accepted.attemptId },
  );
  const restarted = admitAuthorizedWorkAttempt(
    authority,
    admittedInput,
    () => true,
  );
  assert.equal(restarted.status, "queued");
  assert.notEqual(restarted.attemptId, accepted.attemptId);
  const recoveryEntries = path.join(root, ".crdd", "recovery");
  const queueBeforeRecoveryLoss = fs.readFileSync(queue, "utf8");
  fs.renameSync(recoveryEntries, `${recoveryEntries}.retained`);
  try {
    assert.notEqual(
      admitAuthorizedWorkAttempt(authority, admittedInput, () => true).status,
      "queued",
    );
    assert.notEqual(
      (await prepareWorkspaceWorkAttempt(authority, id)).status,
      "prepared",
    );
    assert.equal(fs.readFileSync(queue, "utf8"), queueBeforeRecoveryLoss);
    assert.equal(fs.existsSync(path.join(root, target.relativePath)), true);
  } finally {
    fs.renameSync(`${recoveryEntries}.retained`, recoveryEntries);
  }
  const handoff = await prepareWorkspaceWorkAttempt(authority, id);
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.observeExecutionTarget()?.executionTree,
    path.join(root, target.relativePath),
  );
  assert.deepEqual(deleteWorkspace(root, id, authority.revalidate), {
    status: "blocked",
    reason: "workspace_busy",
  });
  assert.equal(
    (await handoff.settle({ cleanup: "confirmed", outcome: "paused" })).status,
    "settled",
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  assert.deepEqual(deleteWorkspace(root, id, authority.revalidate), {
    status: "completed",
    value: { status: "blocked", reason: "workspace_busy" },
  });
  const continuation = registerAuthorizedWorkDecision(
    authority,
    {
      kind: "continuation",
      target: { kind: "task", id: admittedInput.taskId },
      basis: { taskId: admittedInput.taskId, attemptId: restarted.attemptId },
      question: "停止した試行を再開しますか",
    },
    () => true,
  );
  assert.equal(continuation.status, "created");
  const decisionId = continuation.decision.id;
  assert.equal(
    answerAuthorizedWorkDecision(
      authority,
      decisionId,
      {
        selectedOption: "resume",
        comment: null,
      },
      () => true,
      () => true,
    ).status,
    "saved",
  );
  assert.equal(
    applyAuthorizedWorkDecision(authority, decisionId, () => true).status,
    "applied",
  );
  assert.equal(
    closeAuthorizedWorkDecision(
      authority,
      decisionId,
      "適用を確認",
      () => true,
      () => true,
    ).status,
    "saved",
  );
  const resumed = await prepareWorkspaceWorkAttempt(authority, id);
  assert.equal(resumed.status, "prepared");
  assert.equal(
    (await resumed.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.deepEqual(
    createWorkspace(root, { ...input, workspaceId: id }, authority.revalidate),
    {
      status: "completed",
      value: { status: "blocked", reason: "workspace_exists" },
    },
  );
  fs.writeFileSync(
    path.join(root, target.relativePath, "example.txt"),
    "未コミット\n",
  );
  const discarded = deleteWorkspace(root, id, authority.revalidate);
  assert.equal(discarded.status, "completed");
  assert.equal(discarded.value.status, "observed");
  assert.equal(discarded.value.git.status, "completed");
  assert.equal(fs.existsSync(path.dirname(queue)), false);
  assert.throws(() =>
    git("show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`),
  );
  assert.equal(
    admitAuthorizedWorkAttempt(authority, admittedInput, () => true).status,
    "blocked",
  );
  const held = "12345678-0000-4000-8000-000000000003";
  const heldTarget = workspaceWorktreeTarget(held);
  let lockFile: string | undefined;
  let generation: string | undefined;
  const rm = fs.rmSync;
  const releaseFault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof rm>) => {
      if (
        typeof args[0] === "string" &&
        path
          .basename(args[0])
          .startsWith("execution-model.workspace-registration.")
      ) {
        lockFile = args[0];
        generation = lockGeneration(lockFile);
        throw Error("fixture_registration_release_failed");
      }
      return rm(...args);
    },
  );
  const unconfirmed = (() => {
    try {
      return executeWorkspaceRegistrationMutation(
        {
          root: authority.root,
          principalId: authority.principalId,
          authorizeWorkWrite: authority.revalidate,
        },
        held,
        { kind: "create", fields: input },
      );
    } finally {
      releaseFault.mock.restore();
    }
  })();
  assert.deepEqual(unconfirmed, {
    status: "unconfirmed",
    reason: "workspace_unavailable",
    workspaceId: held,
  });
  assert.ok(lockFile);
  assert.ok(generation);
  assert.equal(lockGeneration(lockFile), generation);
  assert.equal(
    git("rev-parse", `refs/heads/${heldTarget.branch}`),
    input.baseCommit,
  );
  assert.equal(
    fs.existsSync(
      path.join(root, path.dirname(heldTarget.relativePath), "queue.json"),
    ),
    false,
  );
  rm(lockFile);
  const swapped = "12345678-0000-4000-8000-000000000004";
  const swappedTarget = workspaceWorktreeTarget(swapped);
  const swappedParent = path.join(
    root,
    path.dirname(swappedTarget.relativePath),
  );
  const moveParent = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof rm>) => {
      rm(...args);
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        fs.renameSync(swappedParent, `${swappedParent}-original`);
        fs.mkdirSync(swappedParent);
      }
    },
  );
  try {
    assert.deepEqual(
      createWorkspace(
        root,
        { ...input, workspaceId: swapped },
        authority.revalidate,
      ),
      { status: "unconfirmed", started: true },
    );
  } finally {
    moveParent.mock.restore();
  }
  assert.equal(
    fs.existsSync(path.join(`${swappedParent}-original`, "queue.json")),
    true,
  );
  assert.equal(fs.existsSync(path.join(swappedParent, "queue.json")), false);
  const corrupted = "12345678-0000-4000-8000-000000000005";
  const corruptedTarget = workspaceWorktreeTarget(corrupted);
  const corruptedQueue = path.join(
    root,
    path.dirname(corruptedTarget.relativePath),
    "queue.json",
  );
  const replaceQueue = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof rm>) => {
      rm(...args);
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        fs.renameSync(corruptedQueue, `${corruptedQueue}.original`);
        fs.mkdirSync(corruptedQueue);
      }
    },
  );
  try {
    assert.deepEqual(
      createWorkspace(
        root,
        { ...input, workspaceId: corrupted },
        authority.revalidate,
      ),
      { status: "unconfirmed", started: true },
    );
  } finally {
    replaceQueue.mock.restore();
  }
  assert.equal(fs.lstatSync(corruptedQueue).isDirectory(), true);
  assert.equal(
    git("rev-parse", `refs/heads/${corruptedTarget.branch}`),
    input.baseCommit,
  );
  const changedName = "12345678-0000-4000-8000-00000000000a";
  const changedParent = path.join(
    root,
    path.dirname(workspaceWorktreeTarget(changedName).relativePath),
  );
  const changedQueue = path.join(changedParent, "queue.json");
  const replaceName = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === `${changedQueue}.pending` && args[1] === "wx")
        fs.writeFileSync(
          path.join(changedParent, "workspace.json"),
          JSON.stringify({ name: "外部で差し替えた名前" }),
        );
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      createWorkspace(
        root,
        { ...input, workspaceId: changedName },
        authority.revalidate,
      ),
      { status: "unconfirmed", started: true },
    );
    assert.equal(fs.existsSync(changedQueue), false);
  } finally {
    replaceName.mock.restore();
  }
  const registrationsAfterInterruptedCreate = git(
    "worktree",
    "list",
    "--porcelain",
  );
  assert.deepEqual(
    createWorkspace(
      root,
      { ...input, workspaceId: changedName },
      authority.revalidate,
    ),
    { status: "unconfirmed", started: true },
  );
  assert.equal(
    git("worktree", "list", "--porcelain"),
    registrationsAfterInterruptedCreate,
  );
  assert.equal(fs.existsSync(changedQueue), false);
  const retiring = "12345678-0000-4000-8000-000000000006";
  const retiringTarget = workspaceWorktreeTarget(retiring);
  const retiringParent = path.join(
    root,
    path.dirname(retiringTarget.relativePath),
  );
  assert.equal(
    createWorkspace(
      root,
      { ...input, workspaceId: retiring },
      authority.revalidate,
    ).status,
    "completed",
  );
  const retiringQueue = path.join(retiringParent, "queue.json");
  const retiringMetadata = path.join(retiringParent, "workspace.json");
  const unlink = fs.unlinkSync;
  const retireFault = t.mock.method(
    fs,
    "unlinkSync",
    (...args: Parameters<typeof unlink>) => {
      if (String(args[0]) === retiringQueue)
        throw Error("fixture_queue_removal_failed");
      return unlink(...args);
    },
  );
  const retired = (() => {
    try {
      return deleteWorkspace(root, retiring, authority.revalidate);
    } finally {
      retireFault.mock.restore();
    }
  })();
  assert.equal(retired.status, "unconfirmed");
  assert.equal(
    fs.existsSync(path.join(root, retiringTarget.relativePath)),
    false,
  );
  assert.throws(() =>
    git(
      "show-ref",
      "--verify",
      "--quiet",
      `refs/heads/${retiringTarget.branch}`,
    ),
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(retiringMetadata, "utf8")), {
    name: input.name,
    deleting: true,
  });
  assert.equal(fs.existsSync(path.join(retiringParent, "queue.json")), true);
  assert.equal(
    admitAuthorizedWorkAttempt(
      authority,
      {
        ...admittedInput,
        workspaceId: retiring,
      },
      () => true,
    ).status,
    "blocked",
  );
  const unfinished = "12345678-0000-4000-8000-000000000008";
  const unfinishedTarget = workspaceWorktreeTarget(unfinished);
  const unfinishedParent = path.join(
    root,
    path.dirname(unfinishedTarget.relativePath),
  );
  assert.equal(
    createWorkspace(
      root,
      { ...input, workspaceId: unfinished },
      authority.revalidate,
    ).status,
    "completed",
  );
  const rmdir = fs.rmdirSync;
  const parentRemoval = t.mock.method(
    fs,
    "rmdirSync",
    (...args: Parameters<typeof rmdir>) => {
      if (String(args[0]) === unfinishedParent)
        throw Error("fixture_parent_removal_failed");
      return rmdir(...args);
    },
  );
  try {
    assert.equal(
      deleteWorkspace(root, unfinished, authority.revalidate).status,
      "unconfirmed",
    );
  } finally {
    parentRemoval.mock.restore();
  }
  assert.deepEqual(fs.readdirSync(unfinishedParent), []);
  assert.throws(() =>
    git(
      "show-ref",
      "--verify",
      "--quiet",
      `refs/heads/${unfinishedTarget.branch}`,
    ),
  );
  const retriedTail = deleteWorkspace(root, unfinished, authority.revalidate);
  assert.equal(retriedTail.status, "completed");
  assert.equal(retriedTail.value.status, "observed");
  assert.equal(retriedTail.value.git.status, "completed");
  assert.equal(fs.existsSync(unfinishedParent), false);
  const coordinating = "12345678-0000-4000-8000-000000000009";
  const coordinatingTarget = workspaceWorktreeTarget(coordinating);
  assert.equal(
    createWorkspace(
      root,
      { ...input, workspaceId: coordinating },
      authority.revalidate,
    ).status,
    "completed",
  );
  const objective = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "objective",
      title: "Workspaceを調停するObjective",
      definition: {
        purpose: "Workspaceを調停する",
        acceptanceCriteria: ["完了"],
      },
    },
    () => true,
  );
  assert.equal(objective.status, "created");
  const objectiveId = objective.id;
  const firstTask = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "task",
      title: "調停の先頭Task",
      objectiveId,
      definition: {
        instruction: "確認する",
        acceptanceCriteria: ["完了"],
        allowedPaths: ["example.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(firstTask.status, "created");
  const firstTaskId = firstTask.id;
  assert.equal(
    admitAuthorizedWorkAttempt(
      authority,
      {
        requester: { kind: "local", principalId: authority.principalId },
        kind: "objective",
        objectiveId,
        workspaceId: coordinating,
      },
      () => true,
    ).status,
    "queued",
  );
  const lastAttempt = await prepareWorkspaceWorkAttempt(
    authority,
    coordinating,
  );
  assert.equal(lastAttempt.status, "prepared");
  assert.equal(lastAttempt.item.taskId, firstTaskId);
  assert.equal(
    (await lastAttempt.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(
        path.join(
          root,
          path.dirname(coordinatingTarget.relativePath),
          "queue.json",
        ),
        "utf8",
      ),
    ),
    [],
  );
  assert.deepEqual(deleteWorkspace(root, coordinating, authority.revalidate), {
    status: "completed",
    value: { status: "blocked", reason: "workspace_busy" },
  });
  assert.equal(
    fs.existsSync(path.join(root, coordinatingTarget.relativePath)),
    true,
  );
  assert.equal(
    git("rev-parse", `refs/heads/${coordinatingTarget.branch}`),
    input.baseCommit,
  );

  // GitがWorktreeを破棄した後でRefの削除だけが失敗する場合も、同じ操作で復旧する。
  const refOnly = "12345678-0000-4000-8000-00000000000b";
  const refOnlyTarget = workspaceWorktreeTarget(refOnly);
  const refOnlyName = `refs/heads/${refOnlyTarget.branch}`;
  const refOnlyParent = path.join(
    root,
    path.dirname(refOnlyTarget.relativePath),
  );
  assert.equal(
    createWorkspace(
      root,
      { ...input, workspaceId: refOnly },
      authority.revalidate,
    ).status,
    "completed",
  );
  const spawn = childProcess.spawnSync;
  let deniedRefRemoval = 0;
  const refRemoval = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const argv = args[1];
      if (
        Array.isArray(argv) &&
        argv.includes("update-ref") &&
        argv.includes("-d") &&
        argv.includes(refOnlyName)
      ) {
        deniedRefRemoval++;
        return {
          pid: 0,
          status: 1,
          signal: null,
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          output: [],
        };
      }
      return spawn(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    const interrupted = deleteWorkspace(root, refOnly, authority.revalidate);
    assert.equal(interrupted.status, "completed");
    assert.equal(interrupted.value.status, "observed");
    assert.equal(interrupted.value.git.status, "blocked");
    assert.equal(interrupted.value.git.reason, "worktree_branch_remove_failed");
    assert.equal(interrupted.value.git.effectIssued, true);
    assert.equal(interrupted.value.git.worktreeRemoved, true);
  } finally {
    refRemoval.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(deniedRefRemoval, 1);
  assert.equal(
    fs.existsSync(path.join(root, refOnlyTarget.relativePath)),
    false,
  );
  assert.equal(git("rev-parse", refOnlyName), input.baseCommit);
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(path.join(refOnlyParent, "workspace.json"), "utf8"),
    ),
    { name: input.name, deleting: true },
  );
  const workspaceModule = new URL(
    "../../src/service/workspace.ts",
    import.meta.url,
  );
  const child = execFileSync(
    process.execPath,
    [
      "-e",
      `import(${JSON.stringify(workspaceModule.href)}).then(({deleteWorkspace})=>process.stdout.write(JSON.stringify(deleteWorkspace(process.argv[1], process.argv[2], ()=>true))));`,
      root,
      refOnly,
    ],
    { cwd: root, encoding: "utf8", timeout: 30_000 },
  );
  const reentered = JSON.parse(child);
  assert.equal(reentered.status, "completed");
  assert.equal(reentered.value.status, "observed");
  assert.equal(reentered.value.git.status, "completed");
  assert.equal(fs.existsSync(refOnlyParent), false);
  assert.equal(
    childProcess.spawnSync("git", ["show-ref", "--exists", refOnlyName], {
      cwd: root,
      windowsHide: true,
    }).status,
    2,
  );
  assert.equal(
    fs.existsSync(path.join(root, coordinatingTarget.relativePath)),
    true,
  );
  assert.equal(
    git("rev-parse", `refs/heads/${coordinatingTarget.branch}`),
    input.baseCommit,
  );

  // Gitが消えた後に残ったファイルは、同じ破棄操作で片付ける。
  const retried = deleteWorkspace(root, retiring, authority.revalidate);
  assert.equal(retried.status, "completed");
  assert.equal(retried.value.status, "observed");
  assert.equal(retried.value.git.status, "completed");
  assert.equal(fs.existsSync(retiringParent), false);
  assert.equal(
    createWorkspace(
      root,
      { ...input, workspaceId: retiring },
      authority.revalidate,
    ).status,
    "completed",
  );
  let retirementAuthorized = true;
  const revoke = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (String(args[1]) === retiringMetadata) retirementAuthorized = false;
    },
  );
  const hidden = (() => {
    try {
      return deleteWorkspace(
        root,
        retiring,
        () => retirementAuthorized && authority.revalidate(),
      );
    } finally {
      revoke.mock.restore();
    }
  })();
  assert.deepEqual(hidden, { status: "unconfirmed", started: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(retiringMetadata, "utf8")), {
    name: input.name,
    deleting: true,
  });
  assert.equal(
    git("rev-parse", `refs/heads/${retiringTarget.branch}`),
    input.baseCommit,
  );
  assert.equal(
    fs.existsSync(path.join(root, retiringTarget.relativePath)),
    true,
  );
});

test("受付中にマージ競合が始まってもObjectiveは動かず、通常の単発Taskで対処できる", async (t) => {
  const directory = createRepositoryTestDirectory("work-merge-conflict-");
  t.after(directory.cleanup);
  const root = directory.path;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, {
      cwd,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
  git(root, "init", "--quiet", "--template=");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.test");
  git(root, "config", "core.autocrlf", "false");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  const file = "example.txt";
  const commit = (cwd: string, body: string) => {
    fs.writeFileSync(path.join(cwd, file), `${body}\n`);
    git(cwd, "add", "--", file);
    git(cwd, "-c", "core.autocrlf=false", "commit", "-qm", body);
    return git(cwd, "rev-parse", "HEAD");
  };
  const baseCommit = commit(root, "base");
  const baseBranch = git(root, "symbolic-ref", "--short", "HEAD");
  const repo = getRepository(root);
  assert.equal(repo.status, "completed");
  const allowed = () => true;
  const access = {
    ...createWorkStorageTarget(repo.capability, root, "fixture"),
    root: { directory: root },
    revalidate: allowed,
    projectId: "fixture",
    requester: { kind: "local", principalId: "fixture" } as const,
    authorizeWorkRead: allowed,
    authorizeWorkWrite: allowed,
    canOfferWorkActions: allowed,
  };
  assert.equal(
    prepareFixtureWorkStorage(access, access.prepareDirectory).status,
    "ready",
  );
  const source = randomUUID();
  const independent = randomUUID();
  for (const workspaceId of [source, independent]) {
    assert.deepEqual(
      executeWorkspaceRegistrationMutation(
        {
          root: { directory: root },
          principalId: "operator",
          authorizeWorkWrite: allowed,
        },
        workspaceId,
        {
          kind: "create",
          fields: { name: "調査用の作業領域", baseCommit, baseBranch },
        },
      ),
      {
        status: "created",
        workspaceId,
      },
    );
  }
  const sourceCommit = commit(
    path.join(root, workspaceWorktreeTarget(source).relativePath),
    "isolation",
  );
  const primaryHead = commit(root, "primary");
  const registerTask = (title: string, objectiveId: string | null = null) => {
    const result = createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        title,
        objectiveId,
        definition: {
          instruction: "有限の試験",
          acceptanceCriteria: ["完了"],
          allowedPaths: [file],
          readPaths: [],
        },
      },
      allowed,
    );
    assert.equal(result.status, "created");
    return result.id;
  };
  const queue = (title: string, workspaceId: string) => {
    const taskId = registerTask(title);
    const admitted = admitAuthorizedWorkAttempt(
      access,
      {
        requester: { kind: "local", principalId: access.principalId },
        kind: "task",
        taskId,
        workspaceId,
      },
      () => true,
    );
    assert.equal(admitted.status, "queued");
    return { taskId, attemptId: admitted.attemptId };
  };
  const { taskId: pausedTaskId, attemptId: pausedId } = queue(
    "paused-direct",
    "direct",
  );
  const active = await prepareWorkspaceWorkAttempt(access, "direct");
  assert.equal(active.status, "prepared");
  assert.equal(active.item.attemptId, pausedId);
  assert.equal(
    (await active.settle({ cleanup: "confirmed", outcome: "paused" })).status,
    "settled",
  );
  const { taskId: directTaskId, attemptId: directId } = queue(
    "direct-task",
    "direct",
  );
  const { attemptId: independentId } = queue("independent-task", independent);
  const objective = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "マージと調停が競合するObjective",
      definition: { purpose: "調停を開始する", acceptanceCriteria: ["完了"] },
    },
    allowed,
  );
  assert.equal(objective.status, "created");
  const objectiveId = objective.id;
  const member = registerTask("マージと調停が競合するTask", objectiveId);
  const startObjective = (authorizeWorkWrite: () => boolean) =>
    executeWorkAttemptOperation(
      { ...access, authorizeWorkWrite },
      {
        kind: "admit",
        input: { kind: "objective", objectiveId, workspaceId: "direct" },
      },
    );
  const directQueue = path.join(
    root,
    ".crdd",
    "workspaces",
    "direct",
    "queue.json",
  );
  const definitions = [
    path.join(root, ".crdd", "works", "objectives", `${objectiveId}.json`),
    path.join(root, ".crdd", "works", "tasks", `${member}.json`),
    directQueue,
  ];
  const saved = definitions.map((file) => fs.readFileSync(file));
  for (const changeOn of [2, 4]) {
    let writeChecks = 0;
    assert.deepEqual(
      await startObjective(() => {
        // 初回観測の直後と、最初の受付再確認を過ぎた位置の両方で競合を起こす。
        if (++writeChecks === changeOn) {
          assert.throws(() => git(root, "merge", "--no-edit", sourceCommit), {
            status: 1,
          });
        }
        return true;
      }),
      { status: "blocked", reason: "workspace_unavailable" },
    );
    assert.ok(writeChecks >= changeOn);
    assert.deepEqual(
      definitions.map((file) => fs.readFileSync(file)),
      saved,
    );
    assert.equal(
      definitions.some((file) => fs.existsSync(`${file}.pending`)),
      false,
    );
    if (changeOn === 2) git(root, "merge", "--abort");
  }
  assert.deepEqual(await startObjective(allowed), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  const before = readWorkAttemptState(access, directTaskId, directId);
  assert.equal(before.status, "available");
  const newDirect = registerTask("new-direct");
  const newIsolation = registerTask("new-isolation");
  const admit = (taskId: string, workspaceId: string) =>
    executeWorkAttemptOperation(access, {
      kind: "admit",
      input: { kind: "task", taskId, workspaceId },
    });
  const beforeResume = readWorkAttemptState(access, pausedTaskId, pausedId);
  const beforeResumeQueue = fs.readFileSync(directQueue);
  assert.deepEqual(await admit(pausedTaskId, "direct"), {
    status: "blocked",
    reason: "task_in_use",
  });
  assert.deepEqual(
    readWorkAttemptState(access, pausedTaskId, pausedId),
    beforeResume,
  );
  assert.deepEqual(fs.readFileSync(directQueue), beforeResumeQueue);
  const next = await admit(newDirect, "direct");
  assert.equal(next.status, "queued");
  assert.equal((await admit(newIsolation, independent)).status, "queued");
  assert.deepEqual(await prepareWorkspaceWorkAttempt(access, "direct"), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  assert.deepEqual(
    readWorkAttemptState(access, directTaskId, directId),
    before,
  );
  assert.equal(git(root, "rev-parse", "HEAD"), primaryHead);
  assert.equal(git(root, "rev-parse", "MERGE_HEAD"), sourceCommit);
  const other = await prepareWorkspaceWorkAttempt(access, independent);
  assert.equal(other.status, "prepared");
  assert.equal(other.item.attemptId, independentId);
  assert.equal(
    (await other.settle({ cleanup: "confirmed", outcome: "completed" })).status,
    "settled",
  );
  const direct = await prepareWorkspaceWorkAttempt(
    access,
    "direct",
    { taskId: directTaskId, attemptId: directId },
    "standalone",
  );
  assert.equal(direct.status, "prepared");
  assert.equal(direct.item.attemptId, directId);
  assert.equal(
    (await direct.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.equal(git(root, "rev-parse", "MERGE_HEAD"), sourceCommit);
  assert.equal(git(root, "rev-parse", "HEAD"), primaryHead);
  git(root, "merge", "--abort");
});

for (const action of ["admit", "resumeObjective"] as const) {
  test(`D9 記録の最初の書込み前とfsync後を区別する: ${action}`, async (t) => {
    for (const boundary of ["before_write", "after_fsync"] as const) {
      await t.test(boundary, async (t) => {
        const { root, git, authority, input } = splitWorkspaceFixture(
          t,
          "work-merge-publication-",
        );
        git("config", "user.name", "Fixture");
        git("config", "user.email", "fixture@example.test");
        const file = "conflict.txt";
        const commit = (text: string) => {
          fs.writeFileSync(path.join(root, file), `${text}\n`);
          git("add", "--", file);
          git("commit", "-qm", text);
          return git("rev-parse", "HEAD");
        };
        commit("base");
        git("branch", "merge-source");
        const primary = commit("primary");
        git("switch", "-q", "merge-source");
        const mergeSource = commit("source");
        git("switch", "-q", input.baseBranch);
        const repo = getRepository(root);
        assert.equal(repo.status, "completed");
        const allowed = authority.revalidate;
        const access = {
          ...createWorkStorageTarget(repo.capability, root, "fixture"),
          ...authority,
          projectId: "fixture",
          requester: {
            kind: "local",
            principalId: authority.principalId,
          } as const,
          authorizeWorkRead: allowed,
          authorizeWorkWrite: allowed,
          canOfferWorkActions: allowed,
        };
        const objective = createAuthorizedWorkDefinition(
          access,
          {
            kind: "objective",
            title: "出版時にマージを照合するObjective",
            definition: {
              purpose: "調停を確認する",
              acceptanceCriteria: ["完了"],
            },
          },
          allowed,
        );
        assert.equal(objective.status, "created");
        const objectiveId = objective.id;
        const task = createAuthorizedWorkDefinition(
          access,
          {
            kind: "task",
            title: "出版時にマージを照合するTask",
            objectiveId,
            definition: {
              instruction: "作業を確認する",
              acceptanceCriteria: ["完了"],
              allowedPaths: [file],
              readPaths: [],
            },
          },
          allowed,
        );
        assert.equal(task.status, "created");
        const taskId = task.id;
        const admission = {
          kind: "admit",
          input: { kind: "objective", objectiveId, workspaceId: "direct" },
        } as const;
        const publishedState = action === "admit" ? "waiting" : "running";
        if (action === "resumeObjective") {
          assert.equal(
            (await executeWorkAttemptOperation(access, admission)).status,
            "queued",
          );
          const existing = await prepareWorkspaceWorkAttempt(access, "direct");
          assert.equal(existing.status, "prepared");
          assert.equal(
            (
              await existing.settle({
                cleanup: "confirmed",
                outcome: "completed",
              })
            ).status,
            "settled",
          );
          assert.equal(
            (
              await executeWorkAttemptOperation(access, {
                kind: "pauseObjective",
                objectiveId,
              })
            ).status,
            "saved",
          );
        }
        const area = path.join(root, ".crdd");
        const recovery = path.join(area, "recovery");
        const objectiveFile = path.join(
          area,
          "works",
          "objectives",
          `${objectiveId}.json`,
        );
        const pending = `${objectiveFile}.pending`;
        const savedFiles = [
          objectiveFile,
          path.join(area, "works", "tasks", `${taskId}.json`),
          path.join(area, "workspaces", "direct", "queue.json"),
        ];
        const original = savedFiles.map((name) => fs.readFileSync(name));
        assert.equal(
          JSON.parse(original[0]?.toString("utf8") ?? "null").state,
          action === "admit" ? "idle" : "paused",
        );
        const recoveryBefore = fs.readdirSync(recovery).sort();
        let fired = false;
        let pendingFd: number | undefined;
        let writes = 0;
        let generation: string | undefined;
        const merge = () => {
          assert.equal(fired, false);
          fired = true;
          assert.throws(() => git("merge", "--no-edit", mergeSource), {
            status: 1,
          });
        };
        const open = fs.openSync;
        const observe = t.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => {
            const openingPending =
              String(args[0]) === pending && args[1] === "wx";
            if (openingPending) writes++;
            const fd = open(...args);
            if (openingPending) pendingFd = fd;
            return fd;
          },
        );
        const stringify = JSON.stringify;
        const sync = fs.fsyncSync;
        const fault =
          boundary === "before_write"
            ? t.mock.method(
                JSON,
                "stringify",
                (...args: Parameters<typeof stringify>) => {
                  const bytes = stringify(...args);
                  const [candidate, replacer, indent] = args;
                  // decode時の確定旧版ではなく、publishが検査前に符号化する次のObjectiveだけ。
                  if (
                    !fired &&
                    replacer === null &&
                    indent === 2 &&
                    candidate &&
                    typeof candidate === "object" &&
                    "id" in candidate &&
                    candidate.id === objectiveId &&
                    "state" in candidate &&
                    candidate.state === publishedState
                  )
                    merge();
                  return bytes;
                },
              )
            : t.mock.method(fs, "fsyncSync", (fd: number) => {
                sync(fd);
                if (!fired && fd === pendingFd) {
                  const key = createHash("sha256")
                    .update(objectiveId)
                    .digest("hex");
                  const lock = path.join(
                    area,
                    "lock",
                    `execution-model.objective.${key}.lock`,
                  );
                  generation = JSON.parse(
                    fs.readFileSync(lock, "utf8"),
                  ).generation;
                  assert.equal(typeof generation, "string");
                  merge();
                }
              });
        const result = await (async () => {
          try {
            return await executeWorkAttemptOperation(
              access,
              action === "admit"
                ? admission
                : { kind: "resumeObjective", objectiveId },
            );
          } finally {
            fault.mock.restore();
            observe.mock.restore();
          }
        })();
        assert.equal(fired, true);
        assert.equal(git("rev-parse", "HEAD"), primary);
        assert.equal(git("rev-parse", "MERGE_HEAD"), mergeSource);
        assert.deepEqual(
          savedFiles.map((name) => fs.readFileSync(name)),
          original,
        );
        assert.ok(
          savedFiles
            .slice(1)
            .every((name) => !fs.existsSync(`${name}.pending`)),
        );
        if (boundary === "before_write") {
          assert.equal(writes, 0);
          assert.equal(fs.existsSync(pending), false);
          assert.deepEqual(fs.readdirSync(recovery).sort(), recoveryBefore);
          assert.deepEqual(result, {
            status: "blocked",
            reason: "workspace_unavailable",
          });
        } else {
          assert.equal(writes, 1);
          const candidate = JSON.parse(fs.readFileSync(pending, "utf8"));
          assert.equal(candidate.state, publishedState);
          assert.equal(candidate.workspaceId, "direct");
          assert.equal(candidate.first.taskId, taskId);
          assert.equal(result.status, "unconfirmed");
          assert.ok("recoveryId" in result && result.recoveryId);
          if (action === "admit") {
            assert.ok("taskId" in result && "attemptId" in result);
            assert.deepEqual(
              { taskId: result.taskId, attemptId: result.attemptId },
              candidate.first,
            );
          } else {
            assert.equal(Object.hasOwn(result, "attemptId"), false);
          }
          const id = result.recoveryId;
          assert.equal(typeof id, "string");
          const owners =
            action === "admit"
              ? `t-${taskId}+o-${objectiveId}`
              : `o-${objectiveId}`;
          const recordName = `work-write.${owners}.${id.slice("work-write.".length)}.json`;
          assert.deepEqual(
            fs.readdirSync(recovery).sort(),
            [...recoveryBefore, recordName].sort(),
          );
          const reader = {
            root: access.root,
            purpose: "recovery",
            revalidate: allowed,
          } as const;
          const expected =
            action === "admit"
              ? {
                  attempt: {
                    kind: "attempt",
                    ...candidate.first,
                    workspaceId: "direct",
                  },
                }
              : {
                  objectiveControl: {
                    kind: "objective-control",
                    objectiveId,
                    publication: {
                      workspaceId: "direct",
                      first: candidate.first,
                      state: "running",
                      generation,
                      outerWorkspaceLocks: true,
                    },
                  },
                };
          assert.deepEqual(readWorkWriteRecovery(reader, id), {
            status: "recorded",
            lockCount: 0,
            gitIgnoreRecoveryRequired: false,
            ...expected,
          });
          assert.deepEqual(
            readWorkWriteRecovery({ ...reader, revalidate: () => false }, id),
            {
              status: "unconfirmed",
            },
          );
        }
      });
    }
  });
}

test("分割保存のDirect実行とGit書込みは同じ実行枠で相互に拒否する", async (t) => {
  const directory = createRepositoryTestDirectory("workspace-git-gate-");
  t.after(directory.cleanup);
  const root = directory.path;
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
  git("init", "--quiet", "--template=");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "# fixture\n");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--allow-empty",
    "-qm",
    "base",
  );
  // 単体の書込みの前提（ManifestとGitのメール）をそろえ、実行枠の排他だけを確かめる。
  git("config", "user.email", "fixture@example.test");
  fs.mkdirSync(path.join(root, ".crdd", "config"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".crdd", "config", "repository-manifest.json"),
    JSON.stringify({
      schema: "crdd/repository-manifest/v2",
      projectId: "project.fixture",
      repositoryId: "repo-a",
      displayName: "自己生成",
      repositoryRole: "development",
      capabilities: [],
      contextSurfaces: [],
      externalSendPolicy: null,
    }),
  );
  const repo = getRepository(root);
  assert.equal(repo.status, "completed");
  const authority = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  assert.equal(
    prepareFixtureWorkStorage(authority, () =>
      prepareExecutionStorageIgnore(repo.capability),
    ).status,
    "ready",
  );
  const task = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "task",
      title: "書込みの競合を確認するTask",
      objectiveId: null,
      definition: {
        instruction: "有限の試験",
        acceptanceCriteria: ["完了"],
        allowedPaths: ["example.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(task.status, "created");
  assert.equal(
    admitAuthorizedWorkAttempt(
      authority,
      {
        requester: { kind: "local", principalId: authority.principalId },
        kind: "task",
        taskId: task.id,
        workspaceId: "direct",
      },
      () => true,
    ).status,
    "queued",
  );
  const request = {
    operation: "prepare",
    workspaceId: "direct",
    paths: ["example.txt"],
  } as const;
  fs.writeFileSync(path.join(root, "example.txt"), "work\n");
  const run = await prepareWorkspaceWorkAttempt(authority, "direct");
  assert.equal(run.status, "prepared");
  const denied = executeRepositoryAction(
    repo.capability,
    request,
    authority.revalidate,
    authority.principalId,
  );
  assert.equal(denied.effectIssued, false);
  assert.equal(classifyRepositoryActionFailure(denied).status, 409);
  const authorizationDenied = executeRepositoryAction(
    repo.capability,
    request,
    () => false,
    authority.principalId,
  );
  assert.equal(authorizationDenied.effectIssued, false);
  assert.equal(
    classifyRepositoryActionFailure(authorizationDenied).status,
    403,
  );
  let workAuthorizationChecks = 0;
  const expired = executeRepositoryAction(
    repo.capability,
    request,
    () => ++workAuthorizationChecks === 1,
    authority.principalId,
  );
  assert.equal(expired.effectIssued, false);
  assert.equal(classifyRepositoryActionFailure(expired).status, 403);
  let active = true;
  const open = fs.openSync;
  const denyOnBusy = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        args[1] === "wx+" &&
        path.basename(String(args[0])).startsWith("execution-model.dispatch.")
      )
        active = false;
      return open(...args);
    },
  );
  try {
    const blocked = executeRepositoryAction(
      repo.capability,
      request,
      () => active,
      authority.principalId,
    );
    assert.equal(active, false);
    assert.equal(blocked.effectIssued, false);
    assert.equal(classifyRepositoryActionFailure(blocked).status, 403);
  } finally {
    denyOnBusy.mock.restore();
  }
  let origin = "";
  const server = createServer((incoming, response) => {
    void handleRepositoryAction({
      incoming,
      response,
      requestSignal: new AbortController().signal,
      requestUrl: new URL(incoming.url ?? "/", origin),
      origin,
      actionToken: "workspace-test-token",
      sharedAccessRoot: undefined,
      readSharedSession: undefined,
      localRepositoryId: "repo-a",
      capability: repo.capability,
    });
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const bound = server.address();
    assert.ok(bound && typeof bound === "object");
    origin = `http://127.0.0.1:${bound.port}`;
    for (const [method, suffix, body] of [
      ["POST", "/workspaces/direct/staging", { path: "example.txt" }],
      ["DELETE", "/workspaces/direct/staging?path=example.txt", undefined],
      ["POST", "/workspaces/direct/commits", { message: "試験" }],
    ] as const) {
      const response = await fetch(
        `${origin}/api/repositories/repo-a${suffix}`,
        {
          method,
          headers: {
            origin,
            "x-crdd-action-token": "workspace-test-token",
            "content-type": "application/json",
          },
          ...(body && { body: JSON.stringify(body) }),
        },
      );
      assert.equal(response.status, 409);
      const payload = await response.json();
      assert.equal(payload.error, "workspace_conflict");
      assert.equal(payload.details.effectIssued, false);
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  assert.equal(git("diff", "--cached", "--name-only"), "");
  assert.equal(
    (await run.settle({ cleanup: "confirmed", outcome: "completed" })).status,
    "settled",
  );
  assert.equal(
    admitAuthorizedWorkAttempt(
      authority,
      {
        requester: { kind: "local", principalId: authority.principalId },
        kind: "task",
        taskId: task.id,
        workspaceId: "direct",
      },
      () => true,
    ).status,
    "queued",
  );
  // Git書込みと同じ枠を、Coordinatorの非同期プロセス観測を通過するまで実際に保持する。
  const { directory: lockDirectory, name, identity } = run.launch.reference;
  const held = acquireLock({ directory: lockDirectory, name, identity });
  assert.equal(held.status, "acquired");
  try {
    assert.deepEqual(await prepareWorkspaceWorkAttempt(authority, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
    assert.equal(held.lock.assertLive(), true);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.equal(
    runAuthorizedWorkWorkspaceMutation(
      root,
      "12345678-0000-4000-8000-000000000001",
      authority.revalidate,
      () => {
        return executeRepositoryAction(
          repo.capability,
          request,
          authority.revalidate,
          authority.principalId,
        ).status;
      },
    ).status,
    "completed",
  );
  assert.equal(git("diff", "--cached", "--name-only"), "example.txt");
  const originalRemove = fs.rmSync;
  let failedPath: string | undefined;
  let generation: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof originalRemove>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        failedPath = args[0];
        generation = lockGeneration(failedPath);
        throw Error("test_workspace_release_failed");
      }
      return originalRemove(...args);
    },
  );
  let failure: unknown;
  try {
    executeRepositoryAction(
      repo.capability,
      { ...request, operation: "unprepare" },
      authority.revalidate,
      authority.principalId,
    );
  } catch (error) {
    failure = error;
  } finally {
    fault.mock.restore();
  }
  assert.ok(
    failure instanceof Error &&
      failure.cause &&
      typeof failure.cause === "object",
  );
  assert.deepEqual(failure.cause, { status: "unconfirmed", started: true });
  assert.ok(failedPath);
  assert.ok(generation);
  assert.equal(lockGeneration(failedPath), generation);
  assert.equal(git("diff", "--cached", "--name-only"), "");
  originalRemove(failedPath);
  assert.equal(
    executeRepositoryAction(
      repo.capability,
      request,
      authority.revalidate,
      authority.principalId,
    ).status,
    "completed",
  );
  const area = path.join(root, ".crdd");
  const displaced = path.join(root, ".crdd-displaced");
  const swap = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof originalRemove>) => {
      originalRemove(...args);
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        fs.renameSync(area, displaced);
        fs.mkdirSync(area);
      }
    },
  );
  try {
    assert.deepEqual(
      runAuthorizedWorkWorkspaceMutation(
        root,
        "direct",
        authority.revalidate,
        () => true,
      ),
      { status: "unconfirmed", started: true },
    );
  } finally {
    swap.mock.restore();
    if (fs.existsSync(displaced)) {
      fs.rmdirSync(area);
      fs.renameSync(displaced, area);
    }
  }
  assert.equal(git("diff", "--cached", "--name-only"), "example.txt");
});

/**
 * 検証Toolが作成・成果確認・終了を所有し、Coordinatorへ管理を渡さない。
 * @responsibility 実Gitの借用対象と自己生成物の回収条件を照合する。
 * @trace RFD-IT-013
 * @precondition Repository-localの合成Gitと固定Base。
 * @stimulus Toolの正式関数で作成・編集・実Byte観測・未確認終了拒否・確認後終了。
 * @observation Git登録、実File、本文Hash、所有Rootのdirty。
 * @oracle Task回収不明では保持し、確認後に専用WorktreeとBranchだけを除去する。
 * @cleanup このCaseが作成したRepository-local Rootだけを回収する。
 * @boundary 実Git／Filesystem。Provider・Docker・認証は使用しない。
 */
test("検証ToolのWorktreeは実Byteを読み取消終了不明では保持し確定後だけ閉じる", (t) => {
  const parent = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, "verification-worktree-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(root)), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  /**
   * 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @responsibility 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @trace RFD-IT-013
   * @precondition 検証済みfixture Rootと固定argv。
   * @stimulus hooks・署名・親GIT環境を無効にして有限時間でGitを呼ぶ。
   * @observation 終了値とstdout、実HEAD・Index。
   * @oracle 正常終了だけ返し本体Gitへ要求を配送しない。
   * @cleanup Caseのfinallyで借用Treeと自己生成Rootを確認後に回収する。
   * @boundary 通信なし実Git。ProviderやDockerは使用しない。
   */
  const git = (args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        `core.hooksPath=${os.devNull}`,
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([k]) => !/^GIT_/iu.test(k)),
          ),
          GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : os.devNull,
          GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : os.devNull,
        },
      },
    ).trim();
  // 一覧は親Repository内のscopeも読めるが、操作Rootはexact検証を要求する。
  assert.equal(getRepository(root).status, "blocked");
  git(["init", "--initial-branch=main", "--template="]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\nignored/\n");
  fs.mkdirSync(path.join(root, "ignored"));
  fs.writeFileSync(path.join(root, "ignored", "tracked.txt"), "tracked\n");
  fs.writeFileSync(path.join(root, "ignored", "untracked.txt"), "private\n");
  fs.writeFileSync(path.join(root, "deleted.txt"), "deleted\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(["add", "source.txt", ".gitignore", "deleted.txt"]);
  git(["add", "-f", "ignored/tracked.txt"]);
  git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "base",
  ]);
  const base = git(["rev-parse", "HEAD"]);
  // Gitの列挙対象だけを読み、無視された内部状態には触れない。
  const index = fs.readFileSync(path.join(root, ".git", "index"));
  fs.mkdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, ".crdd", "state.json"), "private");
  fs.writeFileSync(path.join(root, "source.txt"), "dirty\n");
  fs.writeFileSync(path.join(root, "untracked.txt"), "new\n");
  fs.unlinkSync(path.join(root, "deleted.txt"));
  const firstObservation = readRepositoryEntries(root);
  assert.equal(
    firstObservation.status,
    "completed",
    firstObservation.status === "unavailable"
      ? firstObservation.reason
      : undefined,
  );
  const first = firstObservation.entries;
  const rootCapability = getRepository(root);
  assert.equal(rootCapability.status, "completed");
  assert.ok(rootCapability.capability);
  const deleted = readFile(rootCapability.capability, { path: "deleted.txt" });
  assert.equal(deleted.content, null);
  assert.deepEqual(deleted.selection, {
    path: "deleted.txt",
    blobId: null,
    mode: null,
  });
  assert.ok(
    first.some((entry) => entry.relativePath === "ignored/tracked.txt"),
  );
  assert.equal(
    first.some((entry) => entry.relativePath === "ignored/untracked.txt"),
    false,
  );
  assert.equal(
    first.some((entry) => entry.relativePath === "deleted.txt"),
    true,
  );
  assert.equal(
    first.some((entry) => entry.relativePath.startsWith(".git/")),
    false,
  );
  assert.equal(
    first.some((entry) => entry.relativePath.startsWith(".crdd/")),
    false,
  );
  assert.ok(first.some((entry) => entry.relativePath === "untracked.txt"));
  const read = readExecutionFile(path.join(root, "source.txt"));
  assert.equal(read.content.toString(), "dirty\n");
  assert.equal(read.byteLength, 6);
  fs.rmSync(path.join(root, "untracked.txt"));
  assert.equal(
    readRepositoryEntries(root).entries.some(
      (entry) => entry.relativePath === "untracked.txt",
    ),
    false,
  );
  assert.equal(isExecutionRelativePath("../outside"), false);
  assert.equal(isExecutionRelativePath(".git/index"), false);
  assert.equal(git(["rev-parse", "HEAD"]), base);
  assert.deepEqual(fs.readFileSync(path.join(root, ".git", "index")), index);
  fs.unlinkSync(path.join(root, ".crdd", "state.json"));
  fs.rmdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");

  fs.writeFileSync(path.join(root, "source.txt"), "human dirty\n");
  const prepared = prepareVerificationWorkspace(root, base);
  assert.equal(prepared.prepared, true);
  const target = prepared.target;
  assert.equal(
    fs.readFileSync(path.join(target.executionTree, "source.txt"), "utf8"),
    "base\n",
  );
  const bytes = Buffer.from("result\n");
  fs.writeFileSync(path.join(target.executionTree, "source.txt"), bytes);
  const result = {
    status: "completed",
    cleanupConfirmed: true,
    manualRecoveryRequired: false,
    canonicalRepositoryChanged: false,
    processRestartRequired: false,
    hostRecoveryId: null,
    dockerRecoveryId: null,
    dockerRecoveryIds: [],
    workspaceResult: {
      workspaceId: target.workspaceId,
      changedPaths: ["source.txt"],
      workspaceDeletionIssued: false,
      canonicalRepositoryChanged: false,
    },
  };
  const observed = readVerificationWorkspaceOutput(
    target,
    "source.txt",
    result,
  );
  assert.equal(observed.workspaceId, target.workspaceId);
  assert.equal(
    observed.sha256,
    createHash("sha256").update(bytes).digest("hex"),
  );
  assert.equal(observed.byteLength, bytes.length);
  assert.deepEqual(Buffer.from(observed.contentBase64, "base64"), bytes);
  assert.deepEqual(
    closeVerificationWorkspace(target, { ...result, cleanupConfirmed: false }),
    { status: "retained", cleanupConfirmed: false },
  );
  for (const invalid of [
    { ...result, status: "running" },
    { ...result, processTerminationObserved: false },
    { ...result, canonicalRepositoryChanged: true },
    { ...result, processRestartRequired: true },
    { ...result, manualRecoveryRequired: true },
    { ...result, hostRecoveryId: "host.pending" },
    { ...result, dockerRecoveryId: "docker.pending" },
    { ...result, dockerRecoveryIds: ["docker.pending"] },
    { ...result, workspaceResult: null },
    {
      ...result,
      workspaceResult: { ...result.workspaceResult, workspaceId: randomUUID() },
    },
    {
      ...result,
      workspaceResult: {
        ...result.workspaceResult,
        workspaceDeletionIssued: true,
      },
    },
  ]) {
    assert.deepEqual(closeVerificationWorkspace(target, invalid), {
      status: "retained",
      cleanupConfirmed: false,
    });
    assert.equal(fs.existsSync(target.executionTree), true);
    assert.equal(
      git(["worktree", "list", "--porcelain"])
        .split("\n")
        .filter((l) => l.startsWith("worktree ")).length,
      2,
    );
  }
  assert.equal(fs.existsSync(target.executionTree), true);
  assert.deepEqual(closeVerificationWorkspace(target, result), {
    status: "discarded",
    cleanupConfirmed: true,
  });
  assert.equal(fs.existsSync(target.executionTree), false);
  assert.equal(
    git(["worktree", "list", "--porcelain"])
      .split("\n")
      .filter((l) => l.startsWith("worktree ")).length,
    1,
  );
  assert.equal(git(["branch", "--list", "crdd/workspace/*"]), "");
  assert.equal(
    fs.readFileSync(path.join(root, "source.txt"), "utf8"),
    "human dirty\n",
  );
  assert.equal(git(["rev-parse", "HEAD"]), base);
});

/**
 * DirectとIsolatedの実Treeを複製せず借用する。
 * @responsibility dirty基準、保護領域除外、清掃と寿命分離を確認する。
 * @trace RFD-IT-013
 * @trace PRL-IT-013
 * @precondition Repository-localの自己生成Gitと元Operation。
 * @stimulus 二Taskで同Treeの一つの追跡ファイルを編集し、capture／verify後に一時物だけ回収する。
 * @observation 変更Path、開始基準、元Tree・Git・内部状態。
 * @oracle 既存dirtyは今回変更でなく、Tree／Branchを保持する。
 * @cleanup 自己生成Repositoryと既存Operationを回収する。
 * @boundary 実Git／FS。Provider・Docker・Bundle保存は使わない。
 */
test("借用Workspaceは開始時dirtyを保持し二Task後も同Treeを残す", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "borrowed-workspace-",
  );
  const cleanupOperations: (() => void)[] = [];
  t.after(() => {
    for (const finish of cleanupOperations.reverse()) finish();
    cleanup();
  });
  /**
   * 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @responsibility 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @trace RFD-IT-013
   * @trace PRL-IT-013
   * @precondition 検証済みfixture Rootと固定argv。
   * @stimulus hooks・署名・親GIT環境を無効にして有限時間でGitを呼ぶ。
   * @observation 終了値とstdout、実HEAD・Index。
   * @oracle 正常終了だけ返し本体Gitへ要求を配送しない。
   * @cleanup Caseのfinallyで借用Treeと自己生成Rootを確認後に回収する。
   * @boundary 通信なし実Git。ProviderやDockerは使用しない。
   */
  const git = (args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        `core.hooksPath=${os.devNull}`,
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
          ),
          GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : os.devNull,
          GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : os.devNull,
        },
      },
    ).trim();
  git(["init", "--initial-branch=main", "--template="]);
  fs.mkdirSync(path.join(root, ".git", "info"));
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
  git(["config", "user.name", "Borrowed Test"]);
  git(["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n.env\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(["add", "."]);
  git(["commit", "-m", "base"]);
  const base = git(["rev-parse", "HEAD"]);
  const uuid = registerFixtureWorkspace(root, base, cleanupOperations);
  fs.writeFileSync(path.join(root, "source.txt"), "shared dirty\n");
  for (const workspaceId of [null, uuid]) {
    const tree = workspaceId
      ? path.join(root, ".crdd", "workspaces", uuid, "worktree")
      : root;
    if (workspaceId)
      fs.writeFileSync(path.join(tree, "source.txt"), "prior task\n");
    const target = {
      workspaceId,
      ownerRepositoryRoot: root,
      executionTree: tree,
      baseCommit: workspaceId ? base : null,
      head: workspaceId ? base : null,
    };
    const observedTarget = inspectBorrowedExecutionTarget(root, target);
    assert.deepEqual(observedTarget, target);
    assert.notEqual(observedTarget, target);
    assert.ok(Object.isFrozen(observedTarget));
    assert.ok(
      inspectBorrowedExecutionTarget(root, {
        ...target,
        workspaceId: "upper-correlation-only",
      }),
    );
    assert.equal(
      inspectBorrowedExecutionTarget(root, { ...target, head: "f".repeat(40) }),
      null,
    );
    assert.equal(
      inspectBorrowedExecutionTarget(root, {
        ...target,
        ownerRepositoryRoot: `${tree}-other`,
      }),
      null,
    );
    if (workspaceId) {
      assert.equal(
        inspectBorrowedExecutionTarget(root, { ...target, head: null }),
        null,
      );
      const ownerRef = path.join(root, ".git", "refs", "heads", "main");
      const ownerHead = fs.readFileSync(ownerRef);
      fs.unlinkSync(ownerRef);
      try {
        assert.ok(inspectBorrowedExecutionTarget(root, target));
        // 実行先は指定フォルダとして扱い、HEADのCommit実在を条件にしない。
        assert.ok(
          inspectBorrowedExecutionTarget(root, {
            ...target,
            workspaceId: null,
            executionTree: root,
            baseCommit: null,
            head: null,
          }),
        );
      } finally {
        fs.writeFileSync(ownerRef, ownerHead);
      }
    }
    const internal = path.join(tree, ".crdd");
    fs.mkdirSync(internal, { recursive: true });
    fs.writeFileSync(path.join(internal, "state.json"), "not an input\n");
    fs.writeFileSync(path.join(tree, ".env"), "synthetic-development-value\n");
    const gitFile = workspaceId
      ? path.join(tree, ".git")
      : path.join(tree, ".git", "HEAD");
    const beforeGit = fs.readFileSync(gitFile);
    const canonicalSource = path.join(root, "source.txt");
    const beforeCanonicalSource = fs.readFileSync(canonicalSource);
    for (let turn = 0; turn < 2; turn++) {
      const current = await startFixtureTaskHost(
        root,
        `borrowed-${workspaceId ?? "direct"}-${turn}`,
        cleanupOperations,
        {
          instruction: "元の作業ツリーだけを編集する",
          acceptanceCriteria: ["元の作業領域を試行後も保つ"],
          allowedPaths: ["source.txt"],
          readPaths: ["source.txt"],
        },
        workspaceId ?? "direct",
      );
      try {
        assert.equal(
          readBorrowedExecutionBinding(current.managementCapability)?.target
            .executionTree,
          tree,
        );
        const providerBinding = verifyProviderOperationMount(
          current.managementCapability,
          current.mountCapability,
        );
        assert.equal(providerBinding.mounts.workspace, tree);
        assert.ok("workspaceProtection" in providerBinding);
        assert.equal(
          fs.readFileSync(
            path.join(providerBinding.mounts.workspace, "source.txt"),
            "utf8",
          ),
          turn === 1
            ? "turn-0\n"
            : workspaceId
              ? "prior task\n"
              : "shared dirty\n",
        );
        fs.writeFileSync(path.join(tree, "source.txt"), `turn-${turn}\n`);
        fs.writeFileSync(path.join(internal, "state.json"), `state-${turn}\n`);
      } finally {
        current.finish();
      }
      assert.equal(
        fs.readFileSync(path.join(tree, "source.txt"), "utf8"),
        `turn-${turn}\n`,
      );
      assert.deepEqual(fs.readFileSync(gitFile), beforeGit);
      if (workspaceId)
        assert.deepEqual(
          fs.readFileSync(canonicalSource),
          beforeCanonicalSource,
        );
    }
    if (workspaceId)
      assert.equal(
        git(["rev-parse", `refs/heads/crdd/workspace/${uuid}`]),
        base,
      );
  }
});

/**
 * writeObjectのTest準備責務を実行する。
 *
 * @responsibility writeObjectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus writeObjectを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function writeObject(
  commonDirectory: string,
  objectType: string,
  bytes: Buffer,
) {
  const framed = Buffer.concat([
    Buffer.from(`${objectType} ${bytes.byteLength}\0`),
    bytes,
  ]);
  const objectId = createHash("sha1").update(framed).digest("hex");
  const target = path.join(
    commonDirectory,
    "objects",
    objectId.slice(0, 2),
    objectId.slice(2),
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, deflateSync(framed));
  return objectId;
}

/**
 * treeEntryのTest準備責務を実行する。
 *
 * @responsibility treeEntryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus treeEntryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function treeEntry(mode: string, name: string, objectId: string) {
  return Buffer.concat([
    Buffer.from(`${mode} ${name}\0`),
    Buffer.from(objectId, "hex"),
  ]);
}

/**
 * repositoryのTest準備責務を実行する。
 *
 * @responsibility repositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus repositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function repository(t: TestContext) {
  const root = fs.mkdtempSync(
    path.resolve(
      import.meta.dirname,
      "../../../../.crdd/tests/crdd-workspace-repository-",
    ),
  );
  const cleanupOperations: Array<() => void> = [];
  const rootIdentity = fs.lstatSync(root, { bigint: true });
  const commonDirectory = path.join(root, ".git");
  fs.mkdirSync(path.join(commonDirectory, "info"), { recursive: true });
  fs.writeFileSync(path.join(commonDirectory, "info", "exclude"), ".crdd/\n");
  fs.mkdirSync(path.join(commonDirectory, "refs", "heads"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(commonDirectory, "HEAD"),
    "ref: refs/heads/main\n",
  );
  fs.writeFileSync(
    path.join(commonDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n[user]\n\tname = Fixture\n\temail = fixture@example.invalid\n",
  );
  const readmeId = writeObject(commonDirectory, "blob", Buffer.from("base\n"));
  const sourceId = writeObject(
    commonDirectory,
    "blob",
    Buffer.from("export const value = 1;\n"),
  );
  const sourceTreeId = writeObject(
    commonDirectory,
    "tree",
    treeEntry("100644", "index.ts", sourceId),
  );
  const rootTreeId = writeObject(
    commonDirectory,
    "tree",
    Buffer.concat([
      treeEntry("100644", "README.md", readmeId),
      treeEntry("40000", "src", sourceTreeId),
    ]),
  );
  const commitId = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(
      `tree ${rootTreeId}\nauthor Fixture <fixture@example.invalid> 0 +0000\ncommitter Fixture <fixture@example.invalid> 0 +0000\n\nfixture\n`,
    ),
  );
  fs.writeFileSync(
    path.join(commonDirectory, "refs", "heads", "main"),
    `${commitId}\n`,
  );
  t.after(() => {
    const failures: unknown[] = [];
    for (const cleanup of [...cleanupOperations].reverse()) {
      try {
        cleanup();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "fixture_host_cleanup_unconfirmed");
    const currentIdentity = fs.lstatSync(root, { bigint: true });
    assert.equal(currentIdentity.isDirectory(), true);
    assert.equal(currentIdentity.isSymbolicLink(), false);
    assert.equal(currentIdentity.dev, rootIdentity.dev);
    assert.equal(currentIdentity.ino, rootIdentity.ino);
    assert.equal(currentIdentity.birthtimeNs, rootIdentity.birthtimeNs);
    assert.equal(fs.realpathSync.native(root), root);
    fs.rmSync(root, { recursive: true, force: true });
  });
  return Object.freeze({ root, commonDirectory, commitId, cleanupOperations });
}

/**
 * snapshotRepositoryFilesのTest準備責務を実行する。
 *
 * @responsibility snapshotRepositoryFilesがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus snapshotRepositoryFilesを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function snapshotRepositoryFiles(root: string) {
  return fs
    .readdirSync(root, { recursive: true, encoding: "utf8" })
    .sort()
    .filter(
      (relativePath) =>
        relativePath !== ".crdd" &&
        !relativePath.startsWith(`.crdd${path.sep}`) &&
        !relativePath.startsWith(path.join(".git", "objects") + path.sep) &&
        !relativePath.startsWith(
          path.join(".git", "refs", "heads", "crdd", "operation") + path.sep,
        ) &&
        !relativePath.startsWith(
          path.join(".git", "logs", "refs", "heads", "crdd", "operation") +
            path.sep,
        ) &&
        fs.lstatSync(path.join(root, relativePath)).isFile(),
    )
    .map((relativePath) => ({
      relativePath,
      sha256: createHash("sha256")
        .update(fs.readFileSync(path.join(root, relativePath)))
        .digest("hex"),
    }));
}

/** 借用済みTreeのReviewer準備にはGit一覧を要求しない。 @trace RFD-IT-013 */
test("Reviewerの準備はGitを起動せず借用済みWorkspaceだけを使う", async (t) => {
  const runtime = await startReviewerFixture(repository(t));
  const binding = runtime.policySource;
  const original = childProcess.spawnSync;
  const calls: string[] = [];
  const git = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof original>) => {
      if (/^git(?:\.exe)?$/iu.test(path.basename(String(args[0]))))
        calls.push(String(args[0]));
      return original(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    const prepared = prepareReviewerWorkspace(
      binding,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    assert.equal(prepared?.workspaceReview, true);
    assert.deepEqual(calls, []);
  } finally {
    git.mock.restore();
    syncBuiltinESMExports();
  }
});

/** 実マージの競合をレビュー準備・Host回収で変更しない。 @trace RFD-IT-013 */
test("競合中のDirectとIsolationはレビュー準備と回収でGitの状態を変えない", async (t) => {
  for (const mode of ["direct", "isolation"] as const) {
    await t.test(mode, async (t) => {
      const { root, commitId, cleanupOperations } = repository(t);
      const git = (directory: string, ...args: string[]) =>
        fixtureGit(directory, args);
      git(root, "read-tree", "HEAD");
      git(root, "checkout-index", "--all");
      const file = "README.md";
      const commit = (directory: string, value: string) => {
        fs.writeFileSync(path.join(directory, file), `${value}\n`);
        git(directory, "add", "--", file);
        git(directory, "commit", "--quiet", "-m", value);
        return git(directory, "rev-parse", "HEAD");
      };
      git(root, "switch", "-qc", "incoming");
      const incoming = commit(root, "incoming");
      git(root, "switch", "--quiet", "main");

      const located = getRepository(root);
      assert.equal(located.status, "completed");
      const allowed = () => true;
      const access = {
        ...createWorkStorageTarget(located.capability, root, "fixture"),
        root: { directory: root },
        revalidate: allowed,
        projectId: "fixture",
        requester: { kind: "local", principalId: "fixture" } as const,
        authorizeWorkRead: allowed,
        authorizeWorkWrite: allowed,
        canOfferWorkActions: allowed,
      };
      assert.equal(
        prepareFixtureWorkStorage(access, access.prepareDirectory).status,
        "ready",
      );
      const workspaceId =
        mode === "direct"
          ? "direct"
          : registerFixtureWorkspace(root, commitId, cleanupOperations);
      const tree =
        mode === "direct"
          ? root
          : path.join(root, workspaceWorktreeTarget(workspaceId).relativePath);
      const head = commit(tree, "workspace");
      assert.throws(() => git(tree, "merge", "--no-edit", incoming), {
        status: 1,
      });
      const gitFile = (name: string) =>
        git(tree, "rev-parse", "--path-format=absolute", "--git-path", name);
      const gitPaths = [
        gitFile("index"),
        gitFile("MERGE_HEAD"),
        path.join(tree, file),
      ];
      const before = gitPaths.map((name) => fs.readFileSync(name));
      assert.equal(before[1]?.toString("utf8").trim(), incoming);
      assert.match(before[2]?.toString("utf8") ?? "", /^<<<<<<< /mu);
      const unmerged = git(tree, "ls-files", "--unmerged");
      assert.equal(unmerged.split("\n").length, 3);
      assert.ok(unmerged.split("\n").every((row) => row.endsWith(`\t${file}`)));
      const beforeRefs = git(
        root,
        "for-each-ref",
        "--format=%(refname) %(objectname)",
      );
      const verifyUnchanged = () => {
        assert.deepEqual(
          gitPaths.map((name) => fs.readFileSync(name)),
          before,
        );
        assert.equal(git(tree, "rev-parse", "HEAD"), head);
        assert.equal(git(tree, "ls-files", "--unmerged"), unmerged);
        assert.equal(
          git(root, "for-each-ref", "--format=%(refname) %(objectname)"),
          beforeRefs,
        );
      };

      const task = createAuthorizedWorkDefinition(
        access,
        {
          kind: "task",
          title: "競合を解消するTask",
          objectiveId: null,
          definition: {
            instruction: "競合を解消する",
            acceptanceCriteria: ["競合を確認した"],
            allowedPaths: [file],
            readPaths: [],
          },
        },
        allowed,
      );
      assert.equal(task.status, "created");
      const taskId = task.id;
      let settled = false;
      cleanupOperations.push(() =>
        assert.ok(settled, "終端とGitの保全が未確認のため試験領域を保持する"),
      );
      const admitted = await executeWorkAttemptOperation(access, {
        kind: "admit",
        input: { kind: "task", taskId, workspaceId },
      });
      assert.equal(admitted.status, "queued");
      const prepared = await prepareWorkspaceWorkAttempt(
        access,
        workspaceId,
        {
          taskId,
          attemptId: admitted.attemptId,
        },
        "standalone",
      );
      assert.equal(prepared.status, "prepared");
      const signal = new AbortController().signal;
      let hostPath: string | undefined;
      try {
        const opened = prepared.openHost(signal);
        assert.equal(opened.status, "opened");
        assert.ok(opened.recoveryId);
        assert.match(opened.recoveryId, /^host-operation\.OP-[0-9]+$/u);
        hostPath = path.join(
          root,
          ".crdd",
          "coordinator",
          opened.recoveryId.slice("host-operation.".length),
        );
        assert.ok(fs.lstatSync(hostPath).isDirectory());
        assert.equal(prepared.observeHostRecoveryId(), opened.recoveryId);
        const mount = prepared.prepareExecutionMount();
        assert.equal(mount.status, "prepared");
        const source = bindWorkExternalSendPolicySource(
          mount.managementCapability,
        );
        assert.ok(source);
        const projection = prepareReviewerWorkspace(
          source,
          mount.managementCapability,
          mount.mountCapability,
        );
        assert.equal(projection?.workspaceReview, true);
        const borrowed = readOwnedReviewerWorkspace(
          mount.managementCapability,
          projection.candidateSnapshotId,
        );
        assert.equal(borrowed?.directory, tree);
        verifyUnchanged();
      } finally {
        const ended = await prepared.settle({
          cleanup: "confirmed",
          outcome: "cancelled",
        });
        assert.equal(ended.status, "settled");
        const { directory, name } = prepared.launch.reference;
        assert.throws(() => fs.lstatSync(path.join(directory, name)), {
          code: "ENOENT",
        });
      }
      assert.ok(hostPath);
      const removedHost = hostPath;
      assert.throws(() => fs.lstatSync(removedHost), { code: "ENOENT" });
      verifyUnchanged();
      settled = true;
    });
  }
});

/** 検証用のIsolationを、製品のWorkspace登録で作る。 @trace RFD-IT-013 */
function registerFixtureWorkspace(
  root: string,
  baseCommit: string,
  onExit: (() => void)[],
) {
  const workspaceId = randomUUID();
  let confirmed = false;
  onExit.push(() =>
    assert.ok(
      confirmed,
      `fixture_workspace_creation_unconfirmed: ${workspaceId}`,
    ),
  );
  const created = createWorkspace(
    root,
    {
      workspaceId,
      name: "試験用の作業領域",
      baseBranch: "main",
      baseCommit,
      acceptUncommittedChangesExcluded: true,
    },
    () => true,
    "test-owner",
  );
  assert.equal(created.status, "completed", JSON.stringify(created, null, 2));
  assert.equal(created.value.status, "observed");
  assert.equal(created.value.git.status, "completed");
  confirmed = true;
  return workspaceId;
}

/** 現行のTask受付とHost準備から、選択済みの借用Treeを渡す。 @trace RFD-IT-013 */
async function startReviewerFixture(
  fixture: ReturnType<typeof repository>,
  definition?: Parameters<typeof startFixtureTaskHost>[3],
) {
  const { root, commitId, cleanupOperations } = fixture;
  const workspaceId = registerFixtureWorkspace(
    root,
    commitId,
    cleanupOperations,
  );
  const beforeBorrowing = snapshotRepositoryFiles(root);
  const host = await startFixtureTaskHost(
    root,
    "review-fixture",
    cleanupOperations,
    definition,
    workspaceId,
  );
  const policySource = bindWorkExternalSendPolicySource(
    host.managementCapability,
  );
  assert.ok(policySource);
  const borrowed = readBorrowedExecutionBinding(host.managementCapability);
  assert.ok(borrowed);
  const workspace = borrowed.target.executionTree;
  assert.equal(
    workspace,
    path.join(root, workspaceWorktreeTarget(workspaceId).relativePath),
  );
  assert.deepEqual(snapshotRepositoryFiles(root), beforeBorrowing);
  return { ...host, policySource, workspace };
}

/** 大きいファイルがある借用Treeを本文コピーなしで引き渡す。 @trace RFD-IT-013 */
test("1MiB超のFileも本文を複製せず借用済みWorkspaceでレビューする", async (t) => {
  const source = repository(t);
  const runtime = await startReviewerFixture(source);
  const beforeFiles = snapshotRepositoryFiles(source.root);
  const relative = "src/large.txt";
  const content = "a".repeat(1024 * 1024 + 1);
  fs.writeFileSync(path.join(runtime.workspace, relative), content);
  const { projection: projectionDirectory } =
    verifyOwnedOperationManagementMountBinding(
      runtime.managementCapability,
      runtime.mountCapability,
    ).mounts;
  const projectionBefore = fs.readdirSync(projectionDirectory).sort();
  const projection = prepareReviewerWorkspace(
    runtime.policySource,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  assert.ok(projection?.workspaceReview);
  assert.deepEqual(projection.files, []);
  assert.equal(projection.totalBytes, 0);
  assert.deepEqual(
    fs.readdirSync(projectionDirectory).sort(),
    projectionBefore,
  );
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projection.candidateSnapshotId,
  );
  assert.equal(owned?.directory, runtime.workspace);
  assert.equal(
    fs.readFileSync(path.join(runtime.workspace, relative), "utf8"),
    content,
  );
  assert.deepEqual(snapshotRepositoryFiles(source.root), beforeFiles);
});

/** 実行の個別入力にない通常ファイルも選択済みTree内のレビュー対象になる。 @trace RFD-IT-013 */
test("Reviewerの対象は実行の個別入力ではなく選択済みWorkspace全体", async (t) => {
  const source = repository(t);
  const runtime = await startReviewerFixture(source, {
    instruction: "対象のソースを確認する",
    acceptanceCriteria: ["作業領域のソースを確認した"],
    readPaths: ["src/index.ts"],
    allowedPaths: ["src/index.ts"],
  });
  const binding = runtime.policySource;
  const before = snapshotRepositoryFiles(source.root);
  fs.writeFileSync(path.join(runtime.workspace, "notes.txt"), "review context");
  fs.writeFileSync(path.join(runtime.workspace, "src", "index.ts"), "inside");
  const projection = prepareReviewerWorkspace(
    binding,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  assert.ok(projection?.workspaceReview);
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projection.candidateSnapshotId,
  );
  assert.ok(owned);
  assert.equal(owned.directory, runtime.workspace);
  assert.equal(
    fs.readFileSync(path.join(owned.directory, "notes.txt"), "utf8"),
    "review context",
  );
  assert.ok(
    !owned.masks.some(({ relativePath }) => relativePath === "notes.txt"),
  );
  assert.deepEqual(snapshotRepositoryFiles(source.root), before);
});

for (const [scenario, label] of [
  ["depth", "70段・全Path長1024byte超"],
  ["file_size", "単一File64MiB超"],
  ["junction", "junction entry"],
] as const) {
  /**
   * 大きい正常値は候補化し、junctionは拒否して元Repositoryを保持する。
   *
   * @responsibility 容量・深さとLink境界を混同せず、借用対象を変更・清掃しない。
   * @trace RFD-IT-013
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus 深い長Path、旧64MiB超の実File、junctionを個別に構築する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
   */
  test(`実行後workspaceの${label}は構造条件だけで判定し元Repositoryを保持する`, async (t) => {
    if (scenario === "junction" && process.platform !== "win32") {
      t.skip("Windows junction boundary only");
      return;
    }
    const source = repository(t);
    const runtime = await startReviewerFixture(source);
    const beforeFiles = snapshotRepositoryFiles(source.root);
    const workspaceIdentity = fs.lstatSync(runtime.workspace, { bigint: true });
    const linkPath = path.join(runtime.workspace, "src", "linked");
    let linkCreated = false;
    try {
      if (scenario === "depth") {
        let directory = runtime.workspace;
        for (let depth = 0; depth < 70; depth += 1) {
          directory = path.join(
            directory,
            `depth-${String(depth).padStart(3, "0")}-segment`,
          );
          fs.mkdirSync(directory);
        }
        const relativePath = path
          .relative(runtime.workspace, path.join(directory, "deep.txt"))
          .split(path.sep)
          .join("/");
        assert.ok(Buffer.byteLength(relativePath) > 1024);
        assert.equal(isExecutionRelativePath(relativePath), true);
        fs.writeFileSync(path.join(directory, "deep.txt"), "deep\n");
      } else if (scenario === "file_size") {
        const oversizedFile = path.join(runtime.workspace, "src", "large.bin");
        const descriptor = fs.openSync(oversizedFile, "wx");
        try {
          fs.ftruncateSync(descriptor, 64 * 1024 * 1024 + 1);
        } finally {
          fs.closeSync(descriptor);
        }
        assert.equal(fs.statSync(oversizedFile).size, 64 * 1024 * 1024 + 1);
        const read = readExecutionFile(oversizedFile);
        assert.equal(read.content.length, 64 * 1024 * 1024 + 1);
        assert.equal(
          read.sha256,
          createHash("sha256").update(read.content).digest("hex"),
        );
      } else {
        const target = path.join(runtime.workspace, "src");
        fs.symlinkSync(target, linkPath, "junction");
        linkCreated = true;
        assert.equal(fs.lstatSync(linkPath).isSymbolicLink(), true);
      }
      const captured = prepareReviewerWorkspace(
        runtime.policySource,
        runtime.managementCapability,
        runtime.mountCapability,
      );
      assert.equal(
        captured?.status ?? null,
        scenario === "junction" ? null : "projected",
      );
      assert.deepEqual(snapshotRepositoryFiles(source.root), beforeFiles);
      const currentIdentity = fs.lstatSync(runtime.workspace, { bigint: true });
      assert.equal(currentIdentity.dev, workspaceIdentity.dev);
      assert.equal(currentIdentity.ino, workspaceIdentity.ino);
      assert.equal(currentIdentity.birthtimeNs, workspaceIdentity.birthtimeNs);
    } finally {
      if (linkCreated) {
        assert.equal(fs.lstatSync(linkPath).isSymbolicLink(), true);
        fs.unlinkSync(linkPath);
      }
    }
  });
}

/**
 * 偽の権限、別の作業領域、動的な読取りパスを、現行の試行に結び付けない。
 *
 * @responsibility Task定義の入力検査と、未結合Hostの借用先検査を区別する。
 * @trace RFD-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 不正入力を個別に拒否し、本物のHostと対象で成功する対照を取る。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
test("偽Capability・別Workspace・動的readPathsをFilesystem Effectへ昇格しない", async (t) => {
  const source = repository(t);
  const { root, commitId, cleanupOperations } = source;
  const workspaceId = registerFixtureWorkspace(
    root,
    commitId,
    cleanupOperations,
  );
  const definition = {
    instruction: "許可されたソースだけを参照する",
    acceptanceCriteria: ["別の作業領域を使わない"],
    allowedPaths: ["src/index.ts"],
    readPaths: ["src/index.ts"],
  };
  let trapCalls = 0;
  const rejectProxyTrap = () => {
    trapCalls++;
    throw Error("must not run any Proxy trap");
  };
  const readPaths = new Proxy(definition.readPaths, {
    get: rejectProxyTrap,
    getOwnPropertyDescriptor: rejectProxyTrap,
    ownKeys: rejectProxyTrap,
  });
  const storage = path.join(root, ".crdd");
  const beforeDefinition = fs.readdirSync(storage, { recursive: true }).sort();
  assert.deepEqual(
    createAuthorizedWorkDefinition(
      {
        root: { directory: root },
        principalId: "test-owner",
        revalidate: () => true,
      },
      {
        kind: "task",
        title: "不正なパス入力を拒否するTask",
        objectiveId: null,
        definition: { ...definition, readPaths },
      },
      () => assert.fail("invalid Task reached authorization"),
      () => assert.fail("invalid Task reached storage preparation"),
    ),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.equal(trapCalls, 0);
  assert.deepEqual(
    fs.readdirSync(storage, { recursive: true }).sort(),
    beforeDefinition,
  );
  const { owned, head } = await openFixtureTaskHost(
    root,
    "protective-mount",
    cleanupOperations,
    definition,
    workspaceId,
  );
  const target = {
    workspaceId,
    ownerRepositoryRoot: root,
    executionTree: path.join(
      root,
      workspaceWorktreeTarget(workspaceId).relativePath,
    ),
    baseCommit: head,
    head,
  };
  const projection = path.join(owned.root, "projection");
  const beforeProjection = fs.readdirSync(projection);
  const beforeTree = snapshotRepositoryFiles(target.executionTree);
  let fakeRevalidations = 0;
  assert.equal(
    prepareWorkExecutionMount({ ...owned }, target, () => {
      fakeRevalidations++;
      return target;
    }),
    null,
  );
  assert.equal(fakeRevalidations, 0);
  const other = { ...target, workspaceId: "direct", executionTree: root };
  assert.equal(
    prepareWorkExecutionMount(owned, other, () => other),
    null,
  );
  assert.equal(
    prepareWorkExecutionMount(owned, target, () => ({
      ...target,
      head: "f".repeat(40),
    })),
    null,
  );
  assert.deepEqual(fs.readdirSync(projection), beforeProjection);
  assert.deepEqual(snapshotRepositoryFiles(target.executionTree), beforeTree);
  const mounted = prepareWorkExecutionMount(owned, target, () => target);
  assert.ok(mounted);
  assert.deepEqual(
    readBorrowedExecutionBinding(mounted.managementCapability)?.target,
    target,
  );
});

/** 借用Treeの機密はコピーせずパスを遮蔽し、機密を含む名前は拒否する。 @trace RFD-IT-013 */
test("Reviewerは機密ファイル・ディレクトリを覆い、機密値を含む名前は拒否する", async (t) => {
  for (const scenario of [
    "path",
    "directory",
    "secret-name",
    "content",
  ] as const) {
    const source = repository(t);
    const runtime = await startReviewerFixture(source);
    const relativePath =
      scenario === "path"
        ? ".env"
        : scenario === "directory"
          ? "src/.env.local"
          : scenario === "secret-name"
            ? "src/session_token=abcdefghijklmnopqrstuvwx"
            : "src/index.ts";
    const target = path.join(runtime.workspace, relativePath);
    if (scenario === "directory") {
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, "private.txt"), "ordinary\n");
    } else {
      fs.writeFileSync(
        target,
        scenario === "content"
          ? "OPENAI_API_KEY=synthetic-fixture-value\n"
          : "ordinary\n",
      );
    }
    const projection = prepareReviewerWorkspace(
      runtime.policySource,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    if (scenario === "secret-name") {
      assert.equal(projection, null);
    } else {
      assert.ok(projection?.workspaceReview);
      assert.deepEqual(projection.files, []);
      assert.equal(projection.withheldFileCount, 1, scenario);
      const owned = readOwnedReviewerWorkspace(
        runtime.managementCapability,
        projection.candidateSnapshotId,
      );
      assert.ok(owned);
      assert.ok(
        owned.masks.some(
          (mask) =>
            mask.relativePath === relativePath &&
            mask.kind === (scenario === "directory" ? "directory" : "file"),
        ),
      );
    }
    assert.ok(fs.existsSync(target));
  }
});

/** 遮蔽と作業ツリーの相関を確認し、再準備後に旧根拠で開かない。 @trace RFD-IT-013 */
test("ReviewerのWorkspaceは候補に結び付き再準備後に旧候補では開けない", async (t) => {
  const source = repository(t);
  const runtime = await startReviewerFixture(source);
  const target = path.join(runtime.workspace, "README.md");
  fs.writeFileSync(target, "candidate\n");
  const prepare = () =>
    prepareReviewerWorkspace(
      runtime.policySource,
      runtime.managementCapability,
      runtime.mountCapability,
    );
  const projected = prepare();
  assert.ok(projected?.workspaceReview);
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projected.candidateSnapshotId,
  );
  assert.equal(owned?.directory, runtime.workspace);
  assert.equal(
    readOwnedReviewerWorkspace({}, projected.candidateSnapshotId),
    null,
  );
  fs.writeFileSync(target, "replaced\n");
  const next = prepare();
  assert.ok(next?.workspaceReview);
  assert.notEqual(next.candidateSnapshotId, projected.candidateSnapshotId);
  assert.deepEqual(next.files, []);
  assert.equal(fs.readFileSync(target, "utf8"), "replaced\n");
  assert.equal(
    readOwnedReviewerWorkspace(
      runtime.managementCapability,
      projected.candidateSnapshotId,
    ),
    null,
  );
});

/**
 * 親削除後の読取り失敗を存在確認済みへ補完しない。
 * @responsibility 技術回収成立と上位親Directoryの観測不明を分離する。
 * @trace RFD-IT-013
 * @precondition 分割保存を使う、今回作成した独立作業領域。
 * @stimulus 実rmdir後の親lstatだけEIO。
 * @observation 公開結果と、観測を復元した後の専用資源の不存在。
 * @oracle 不明を成功とせず、同じIDの再処置は対象なし。正本は変更しない。
 * @cleanup 差替え解除後、今回Rootだけ回収する。
 * @boundary 分割保存・実Git。実AI・実Dockerなし。
 */
test("Workspace親の削除後観測不明は未確認のまま保存へ返す", (t) => {
  const { root, git, authority, input } = splitWorkspaceFixture(
    t,
    "workspace-parent-observation-",
  );
  const id = randomUUID();
  const target = workspaceWorktreeTarget(id);
  const directory = path.join(root, path.dirname(target.relativePath));
  const created = createWorkspace(
    root,
    { ...input, workspaceId: id },
    authority.revalidate,
  );
  assert.equal(created.status, "completed");
  assert.equal(created.value.status, "observed");
  assert.equal(created.value.git.status, "completed");
  const discard = () =>
    executeWorkspaceRegistrationMutation(
      {
        root: authority.root,
        principalId: authority.principalId,
        authorizeWorkWrite: authority.revalidate,
      },
      id,
      { kind: "delete", fields: {} },
    );
  const lstat = fs.lstatSync;
  const rmdir = fs.rmdirSync;
  let removed = false;
  let observationFailed = false;
  const watchRemoval = t.mock.method(
    fs,
    "rmdirSync",
    (...args: Parameters<typeof rmdir>) => {
      rmdir(...args);
      if (String(args[0]) === directory) removed = true;
    },
  );
  const failObservation = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstat>) => {
      if (String(args[0]) === directory && removed) {
        observationFailed = true;
        throw Object.assign(new Error("synthetic"), { code: "EIO" });
      }
      return lstat(...args);
    },
  );
  try {
    assert.deepEqual(discard(), {
      status: "unconfirmed",
      reason: "workspace_unavailable",
      workspaceId: id,
    });
  } finally {
    failObservation.mock.restore();
    watchRemoval.mock.restore();
  }
  assert.equal(observationFailed, true);
  assert.throws(() => fs.lstatSync(directory), { code: "ENOENT" });
  assert.equal(
    childProcess.spawnSync(
      "git",
      ["show-ref", "--exists", `refs/heads/${target.branch}`],
      { cwd: root, windowsHide: true },
    ).status,
    2,
  );
  assert.equal(git("rev-parse", "HEAD"), input.baseCommit);
  assert.deepEqual(discard(), {
    status: "blocked",
    reason: "workspace_missing",
  });
});

/**
 * 自己生成fixtureへ準備用Gitを発行する。
 * @responsibility 実験の対照とCommit操作を製品入口から区別する。
 * @trace RFD-IT-029
 * @precondition rootは本試験所有領域。
 * @stimulus 明示したGit引数。
 * @observation stdoutと終了値。
 * @oracle 正常終了だけを返す。
 * @cleanup fixture終了時にまとめて回収。
 * @boundary 実Git、外部通信なし。
 */
function fixtureGit(root: string, args: string[]) {
  const empty = process.platform === "win32" ? "NUL" : os.devNull;
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "commit.gpgSign=false",
      "-c",
      `core.hooksPath=${empty}`,
      ...args,
    ],
    {
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
        ),
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_SYSTEM: empty,
        GIT_TERMINAL_PROMPT: "0",
      },
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    },
  ).trim();
}
