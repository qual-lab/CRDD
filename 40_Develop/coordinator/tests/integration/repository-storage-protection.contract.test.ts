/**
 * Coordinatorの保護Mount用Root準備と借用対象の照合を実Filesystemへ接続する。
 * @packageDocumentation
 * @responsibility 既存内容の保全、観測不能時の作成0、Host清掃結果と借用対象の照合を確認する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @level IT
 * @scope 自己生成Repository-localの通常Directoryと試験所有のGit配置のみ。
 * @boundary Coordinatorの技術Root観測。Gitは試験補助のGit CLIで準備し、AI・Docker・過去保持物は使用しない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import type {
  RepositoryEnvironment,
  RepositoryEnvironmentOperations,
} from "../../src/index.ts";
import {
  bindOwnedIsolationProbe,
  checkRepositoryRuntimeDataProtectionDirectory,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  ensureRepositoryExecutionDataArea,
  getOwnedHostRecoveryId,
  inspectBorrowedExecutionTarget,
  observeRepositoryExecutionDataArea,
  REPOSITORY_AREAS,
  resolveRepositoryExecutionDataPaths,
  verifyOwnedOperationCleanupOutcome,
} from "../../src/lifecycle/host.ts";
import { dispatchWorkspaceHead } from "../../src/lifecycle/workspace.ts";
import { hostRecoveryFixtureName } from "../support/contract-assertions.ts";
import {
  getTestRepository,
  readTestRepositoryLocation,
} from "../support/git-repository.ts";
import {
  createTestRepositoryEnvironment,
  registerTestRepositoryIgnore,
  testEnvironmentOf,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

/** @trace PRL-IT-013 未解決のRootを別の作業領域に置き換えず、起動前に拒否する。 */
test("分割試行は相対Rootのまま保存領域を作らず起動を拒否する", async (t) => {
  const mkdir = t.mock.method(fs, "mkdirSync", () =>
    assert.fail("未解決のRootに保存領域を作成した"),
  );
  const result = await dispatchWorkspaceHead(
    {
      root: { directory: "./unresolved-repository" },
      principalId: "local.email.fixture@example.invalid",
      revalidate: () => true,
    },
    // 相対Rootからは利用側が環境を組み立てられない。発行されていない環境を渡す。
    {} as RepositoryEnvironment,
    {
      taskId: "fixture",
      attemptId: "fixture-attempt",
      workspaceId: "direct",
      origin: "standalone",
    },
    new AbortController().signal,
  );
  assert.deepEqual(result, {
    status: "blocked",
    reason: "execution_unavailable",
  });
  assert.equal(mkdir.mock.calls.length, 0);
});

/**
 * 固定Git構造を持つ新品Rootを用途限定領域へ作る。
 * @responsibility 試験物の所在と終了清掃を同じ実体へ結合する。
 * @trace PRL-IT-013
 * @precondition 現Repositoryを試験補助の配置観測で検証できる。
 * @stimulus .crdd-tmp/tests下の新Directoryへ固定Git管理情報を作る。
 * @observation 検証済みRootと試験終了時の不存在。
 * @oracle 現Repository外又は過去保持物へ書き込まない。
 * @cleanup 新Rootだけを、試験ディレクトリ補助が実体の一致を確認した後に回収する。
 * @boundary Repository-local実Filesystem。
 */
function protectionFixture(t: TestContext) {
  const owned = createRepositoryTestDirectory("co-protection-");
  t.after(owned.cleanup);
  const root = owned.path;
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(
    path.join(root, ".git", "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
  );
  const verified = getTestRepository(root);
  assert.equal(verified.status, "completed");
  return {
    root,
    repository: verified.capability,
    internal: path.join(root, ".crdd"),
  };
}

/** @trace PRL-IT-013 名前付き保存先の入口は未登録領域を処置前に拒否する。 */
test("名前付き保存先は未登録の領域を照会・作成しない", (t) => {
  const f = protectionFixture(t);
  // 型付けされない呼出し元でも、現行の領域名検査で処置前に止まる。
  const unregisteredName: string = "unregistered-fixture";
  const unregisteredArea = unregisteredName as Parameters<
    typeof ensureRepositoryExecutionDataArea
  >[1];
  const unregisteredDirectory = path.join(f.internal, unregisteredName);
  fs.mkdirSync(unregisteredDirectory, { recursive: true });
  const marker = path.join(unregisteredDirectory, "opaque-fixture.txt");
  fs.writeFileSync(marker, "untouched\n");
  const lstat = fs.lstatSync;
  const checked = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstat>) => {
      assert.notEqual(args[0], unregisteredDirectory);
      return Reflect.apply(lstat, fs, args);
    },
  );
  const mkdir = t.mock.method(fs, "mkdirSync", () =>
    assert.fail("未登録の領域を作成した"),
  );
  try {
    const paths = resolveRepositoryExecutionDataPaths(
      testEnvironmentOf(f.repository),
    );
    assert.ok(paths);
    assert.equal(paths.workspaces, path.join(f.internal, "workspaces"));
    // 撤去したリリース領域は名前付きの保存先に含めない。一時物は`.crdd-tmp/tmp`を使う。
    assert.equal(
      (REPOSITORY_AREAS as readonly string[]).includes("release"),
      false,
    );
    assert.equal("release" in paths, false);
    assert.equal(
      (REPOSITORY_AREAS as readonly string[]).includes(unregisteredName),
      false,
    );
    assert.deepEqual(
      observeRepositoryExecutionDataArea(
        testEnvironmentOf(f.repository),
        unregisteredArea,
      ),
      {
        status: "blocked",
        reason: "repository_runtime_data_root_capability_invalid",
        effectIssued: false,
      },
    );
    assert.equal(
      ensureRepositoryExecutionDataArea(
        testEnvironmentOf(f.repository),
        unregisteredArea,
      ),
      null,
    );
  } finally {
    checked.mock.restore();
    mkdir.mock.restore();
  }
  assert.equal(fs.readFileSync(marker, "utf8"), "untouched\n");
});

/** @trace ERB-IT-003 分割保存のHost清掃結果を元の操作と実体の消失に結び付ける。 */
test("分割保存のHost清掃結果は別操作やコピーを受け入れない", (t) => {
  const f = protectionFixture(t);
  assert.deepEqual(
    prepareFixtureWorkStorage(
      { root: { directory: f.root }, revalidate: () => true },
      () => registerTestRepositoryIgnore(f.repository),
    ),
    { status: "ready" },
  );
  const input = {
    root: testEnvironmentOf(f.repository),
    purpose: "isolation_probe" as const,
    recordingCurrent: () => true,
  };
  const first = createOwnedOperationDirectories(input);
  const second = createOwnedOperationDirectories(input);
  const firstProbe = bindOwnedIsolationProbe(first);
  const secondProbe = bindOwnedIsolationProbe(second);
  assert.equal(verifyOwnedOperationCleanupOutcome({}, first), null);
  const recoveryId = getOwnedHostRecoveryId(first);
  assert.equal(firstProbe.read().record.recoveryId, recoveryId);
  const record = path.join(
    f.internal,
    "recovery",
    hostRecoveryFixtureName(recoveryId, "repository"),
  );
  const lock = path.join(
    f.internal,
    "lock",
    `coordinator.host-operation.${recoveryId.slice("host-operation.".length)}.lock`,
  );
  assert.equal(fs.existsSync(lock), true);
  assert.equal(fs.existsSync(record), true);
  const firstOutcome = cleanupOwnedOperationDirectories(first);
  assert.equal(fs.existsSync(first.root), false);
  assert.equal(fs.existsSync(lock), false);
  assert.equal(fs.existsSync(second.root), true);
  const secondOutcome = cleanupOwnedOperationDirectories(second);
  assert.equal(fs.existsSync(second.root), false);
  assert.throws(() => firstProbe.read());
  assert.throws(() => secondProbe.read());
  assert.equal(
    verifyOwnedOperationCleanupOutcome(firstOutcome, first),
    "completed",
  );
  assert.equal(
    verifyOwnedOperationCleanupOutcome(secondOutcome, second),
    "completed",
  );
  assert.equal(verifyOwnedOperationCleanupOutcome(firstOutcome, second), null);
  assert.equal(verifyOwnedOperationCleanupOutcome(secondOutcome, first), null);
  assert.equal(
    verifyOwnedOperationCleanupOutcome({ ...firstOutcome }, first),
    null,
  );
});

/**
 * @trace PRL-IT-013
 * @precondition 新Rootには内部保存領域がまだない。
 * @stimulus observe、prepare、既存状態Fileを置いて再prepareする。
 * @observation absent／readyと元File内容。
 * @oracle observeは作成せず、再prepareは既存内容を破壊しない。
 * @cleanup fixtureのexact Root回収。
 * @boundary 保護Rootの実準備。
 */
test("保護Mountのprepareは既存状態を初期化も削除もしない", (t) => {
  const f = protectionFixture(t);
  assert.equal(
    checkRepositoryRuntimeDataProtectionDirectory(
      testEnvironmentOf(f.repository),
      "observe",
    ),
    "absent",
  );
  assert.equal(fs.existsSync(f.internal), false);
  assert.equal(
    checkRepositoryRuntimeDataProtectionDirectory(
      testEnvironmentOf(f.repository),
      "prepare",
    ),
    "ready",
  );
  const sentinel = path.join(f.internal, "existing-state.json");
  fs.writeFileSync(sentinel, "preserved");
  assert.equal(
    checkRepositoryRuntimeDataProtectionDirectory(
      testEnvironmentOf(f.repository),
      "prepare",
    ),
    "ready",
  );
  assert.equal(
    checkRepositoryRuntimeDataProtectionDirectory(
      testEnvironmentOf(f.repository),
      "observe",
    ),
    "ready",
  );
  assert.equal(fs.readFileSync(sentinel, "utf8"), "preserved");
});

/**
 * @trace PRL-IT-013
 * @precondition 同じ新品RepositoryからDirectとIsolatedの対象を作る。
 * @stimulus 現在の対象、異なる期待HEAD、linkedのDirect、保護先が通常Fileのケースを照合する。
 * @observation 借用対象の確定またはnullと、保護領域が変わらないこと。
 * @oracle 配置の重複を除いても境界・HEAD・保護条件を緩めない。
 * @cleanup fixtureのexact Root回収。
 * @boundary 実Git配置と保護先の読み取り。
 */
test("借用対象はDirectとIsolatedを受け付け不一致を拒否する", (t) => {
  const { root, internal } = protectionFixture(t);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)),
  );
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: {
        ...env,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: path.join(root, "no-global-config"),
      },
    }).trim();
  git("init", "--quiet", "--template=");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "-c",
    "commit.gpgSign=false",
    "commit",
    "--quiet",
    "--allow-empty",
    "-m",
    "fixture",
  );
  const head = git("rev-parse", "HEAD");
  const direct = {
    workspaceId: null,
    ownerRepositoryRoot: root,
    executionTree: root,
    baseCommit: null,
    head: null,
  };
  // 配置の読取りを数え、指定回の読取りだけを観測不能にする。
  let layouts = 0;
  let failLayoutAt = 0;
  let intercepting = true;
  const readLocation = ((
    target: string,
    mode?: "placement" | "placement_and_head",
  ) => {
    if (intercepting && ++layouts === failLayoutAt) return null;
    return mode === undefined
      ? readTestRepositoryLocation(target)
      : readTestRepositoryLocation(target, mode);
  }) as RepositoryEnvironmentOperations["readLocation"];
  const environment = createTestRepositoryEnvironment(root, {
    operations: { readLocation },
  });
  assert.deepEqual(
    inspectBorrowedExecutionTarget(environment, root, direct),
    direct,
  );
  assert.equal(layouts, 2);
  assert.equal(fs.existsSync(internal), false);
  const worktree = path.join(root, "workspace");
  git("worktree", "add", "--quiet", "-b", "fixture-workspace", worktree);
  const isolated = {
    ...direct,
    workspaceId: "fixture",
    executionTree: worktree,
    baseCommit: head,
    head,
  };
  layouts = 0;
  assert.deepEqual(
    inspectBorrowedExecutionTarget(environment, root, isolated),
    isolated,
  );
  assert.equal(layouts, 4);
  layouts = 0;
  failLayoutAt = 4;
  assert.equal(
    inspectBorrowedExecutionTarget(environment, root, isolated),
    null,
  );
  assert.equal(layouts, 4);
  intercepting = false;
  const placement = readTestRepositoryLocation(worktree, "placement_and_head");
  assert.ok(placement);
  assert.deepEqual(
    inspectBorrowedExecutionTarget(environment, root, isolated, placement),
    isolated,
  );
  assert.equal(
    inspectBorrowedExecutionTarget(environment, root, isolated, {
      ...placement,
      gitDirectoryIdentity: `different-${placement.gitDirectoryIdentity}`,
    }),
    null,
  );
  const otherHead = (head.startsWith("1") ? "2" : "1").repeat(40);
  assert.equal(
    inspectBorrowedExecutionTarget(environment, root, {
      ...isolated,
      head: otherHead,
    }),
    null,
  );
  const headPath = path.join(
    git("-C", worktree, "rev-parse", "--absolute-git-dir"),
    "HEAD",
  );
  const savedHead = fs.readFileSync(headPath);
  fs.writeFileSync(headPath, `${otherHead}\n`);
  try {
    assert.equal(
      readTestRepositoryLocation(worktree, "placement_and_head")?.head,
      otherHead,
    );
    assert.equal(
      inspectBorrowedExecutionTarget(environment, root, isolated),
      null,
    );
  } finally {
    fs.writeFileSync(headPath, savedHead);
  }
  assert.equal(
    inspectBorrowedExecutionTarget(environment, worktree, {
      ...direct,
      ownerRepositoryRoot: worktree,
      executionTree: worktree,
    }),
    null,
  );
  fs.writeFileSync(internal, "not a directory");
  assert.equal(inspectBorrowedExecutionTarget(environment, root, direct), null);
  assert.equal(fs.readFileSync(internal, "utf8"), "not a directory");
});

/**
 * @trace PRL-IT-013
 * @precondition 通常の保護Rootと既存状態を用意する。
 * @stimulus RootのlstatへEACCESを注入しobserve／prepareする。
 * @observation blocked、mkdir回数0と既存File不変。
 * @oracle 観測不能を不存在へ変換せず作成しない。
 * @cleanup mockを復元しfixtureだけを回収する。
 * @boundary Node.jsの読取り失敗と作成境界。
 */
test("保護Rootの観測不能はprepareでもmkdirを発行しない", (t) => {
  const f = protectionFixture(t);
  fs.mkdirSync(f.internal);
  const sentinel = path.join(f.internal, "existing-state.json");
  fs.writeFileSync(sentinel, "preserved");
  const original = fs.lstatSync;
  const lstat = t.mock.method(fs, "lstatSync", ((
    target: fs.PathLike,
    ...args: unknown[]
  ) => {
    if (String(target) === f.internal)
      throw Object.assign(new Error("synthetic_denied"), { code: "EACCES" });
    return Reflect.apply(original, fs, [target, ...args]);
  }) as typeof fs.lstatSync);
  const mkdir = t.mock.method(fs, "mkdirSync");
  try {
    assert.equal(
      checkRepositoryRuntimeDataProtectionDirectory(
        testEnvironmentOf(f.repository),
        "observe",
      ),
      "blocked",
    );
    assert.equal(
      checkRepositoryRuntimeDataProtectionDirectory(
        testEnvironmentOf(f.repository),
        "prepare",
      ),
      "blocked",
    );
    assert.equal(mkdir.mock.calls.length, 0);
  } finally {
    lstat.mock.restore();
    mkdir.mock.restore();
  }
  assert.equal(fs.readFileSync(sentinel, "utf8"), "preserved");
});
