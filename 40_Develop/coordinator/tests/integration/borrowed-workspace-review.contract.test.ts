/**
 * 借用済み作業領域の実行・レビュー準備と、検証用Worktreeの終了条件を実Gitで確認する。
 * @packageDocumentation
 * @responsibility Coordinatorの借用対象照合、保護Mount、Reviewerの借用・遮蔽、Host回収がGitの状態を変えないことを確認する。
 * @trace RFD-IT-013
 * @trace PRL-IT-013
 * @level IT
 * @scope 試験所有のRepository-local Git、作業領域、Host。
 * @boundary Coordinatorの技術処理。Gitは試験補助のGit CLIで準備し、Provider・Docker・認証・外部通信は使用しない。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { deflateSync } from "node:zlib";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
} from "@qual-lab/crdd-execution-model";
import {
  bindWorkRepositorySource,
  inspectBorrowedExecutionTarget,
  isExecutionRelativePath,
  prepareReviewerWorkspace,
  prepareWorkExecutionMount,
  readBorrowedExecutionBinding,
  readExecutionFile,
  readOwnedReviewerWorkspace,
  verifyOwnedOperationManagementMountBinding,
} from "../../src/lifecycle/host.ts";
import { verifyProviderOperationMount } from "../../src/lifecycle/selection.ts";
import { prepareWorkspaceWorkAttempt } from "../../src/lifecycle/workspace.ts";
import {
  createTestWorktree,
  getTestRepository,
  testWorkspaceWorktreeTarget,
} from "../support/git-repository.ts";
import {
  createTestRepositoryEnvironment,
  registerTestRepositoryIgnore,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  openFixtureTaskHost,
  startFixtureTaskHost,
} from "../support/task-host-fixture.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import {
  closeVerificationWorkspace,
  prepareVerificationWorkspace,
  readVerificationWorkspaceOutput,
} from "../support/workspace-task-fixture.ts";

/**
 * 自己生成fixtureへ準備用Gitを発行する。
 * @trace RFD-IT-013
 * @precondition rootは本試験所有領域。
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

/** 実行Fileのpathnameとdescriptorを照合できた場合だけ本文を読む。 @trace RFD-IT-013 */
test("実行Fileは非通常・リンクを本文の前に拒否し、開いた後の不一致でも閉じる", (t) => {
  const fixture = createRepositoryTestDirectory("execution-file-read-");
  t.after(fixture.cleanup);
  const source = path.join(fixture.path, "sample.txt");
  const directory = path.join(fixture.path, "directory");
  const content = Buffer.from("synthetic text\n");
  fs.writeFileSync(source, content);
  fs.mkdirSync(directory);
  const observed = fs.lstatSync(source, { bigint: true });
  const read = t.mock.method(fs, "readSync");
  const open = t.mock.method(fs, "openSync");
  const close = t.mock.method(fs, "closeSync");
  assert.deepEqual(readExecutionFile(source, observed), {
    content,
    byteLength: content.byteLength,
    sha256: createHash("sha256").update(content).digest("hex"),
  });
  assert.equal(open.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
  assert.deepEqual(open.mock.calls[0]?.arguments, [source, flags]);
  const reads = read.mock.callCount();
  assert.ok(reads > 0);

  assert.throws(
    () => readExecutionFile(directory),
    /repository_workspace_file_invalid/u,
  );
  assert.equal(open.mock.callCount(), 1);
  assert.equal(read.mock.callCount(), reads);

  // Fileリンクの作成権限がなくても同じ前段を通すため、pathnameの観測だけを代える。
  const lstatSync = fs.lstatSync;
  let rejectAt = 1;
  let calls = 0;
  const linked = {
    ...observed,
    isFile: () => false,
    isSymbolicLink: () => true,
  };
  const lstat = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof fs.lstatSync>) =>
      args[0] === source && ++calls === rejectAt ? linked : lstatSync(...args),
  );
  try {
    assert.throws(
      () => readExecutionFile(source),
      /repository_workspace_file_invalid/u,
    );
    assert.equal(open.mock.callCount(), 1);
    assert.equal(read.mock.callCount(), reads);

    calls = 0;
    rejectAt = 2;
    assert.throws(
      () => readExecutionFile(source, observed),
      /repository_workspace_file_changed/u,
    );
    assert.equal(open.mock.callCount(), 2);
    assert.equal(read.mock.callCount(), reads);
    assert.equal(close.mock.callCount(), 2);
  } finally {
    lstat.mock.restore();
  }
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
  const directory = createRepositoryTestDirectory("verification-worktree-");
  const root = directory.path;
  t.after(() => directory.cleanup());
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
  const read = readExecutionFile(path.join(root, "source.txt"));
  assert.equal(read.content.toString(), "dirty\n");
  assert.equal(read.byteLength, 6);
  fs.rmSync(path.join(root, "untracked.txt"));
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
    const observedTarget = inspectBorrowedExecutionTarget(
      createTestRepositoryEnvironment(root),
      root,
      target,
    );
    assert.deepEqual(observedTarget, target);
    assert.notEqual(observedTarget, target);
    assert.ok(Object.isFrozen(observedTarget));
    assert.ok(
      inspectBorrowedExecutionTarget(
        createTestRepositoryEnvironment(root),
        root,
        {
          ...target,
          workspaceId: "upper-correlation-only",
        },
      ),
    );
    assert.equal(
      inspectBorrowedExecutionTarget(
        createTestRepositoryEnvironment(root),
        root,
        { ...target, head: "f".repeat(40) },
      ),
      null,
    );
    assert.equal(
      inspectBorrowedExecutionTarget(
        createTestRepositoryEnvironment(root),
        root,
        {
          ...target,
          ownerRepositoryRoot: `${tree}-other`,
        },
      ),
      null,
    );
    if (workspaceId) {
      assert.equal(
        inspectBorrowedExecutionTarget(
          createTestRepositoryEnvironment(root),
          root,
          { ...target, head: null },
        ),
        null,
      );
      const ownerRef = path.join(root, ".git", "refs", "heads", "main");
      const ownerHead = fs.readFileSync(ownerRef);
      fs.unlinkSync(ownerRef);
      try {
        assert.ok(
          inspectBorrowedExecutionTarget(
            createTestRepositoryEnvironment(root),
            root,
            target,
          ),
        );
        // 実行先は指定フォルダとして扱い、HEADのCommit実在を条件にしない。
        assert.ok(
          inspectBorrowedExecutionTarget(
            createTestRepositoryEnvironment(root),
            root,
            {
              ...target,
              workspaceId: null,
              executionTree: root,
              baseCommit: null,
              head: null,
            },
          ),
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
        const borrowed = readBorrowedExecutionBinding(
          current.managementCapability,
        );
        assert.ok(borrowed);
        assert.equal(borrowed.target.executionTree, tree);
        const owned = verifyOwnedOperationManagementMountBinding(
          current.managementCapability,
          current.mountCapability,
        );
        const providerBinding = verifyProviderOperationMount(
          current.managementCapability,
          current.mountCapability,
        );
        assert.deepEqual(providerBinding, {
          operationId: owned.operationId,
          mounts: { workspace: tree, tmp: owned.mounts.tmp },
          workspaceProtection: borrowed.protection,
        });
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
  const directory = createRepositoryTestDirectory("crdd-workspace-repository-");
  const root = directory.path;
  const cleanupOperations: Array<() => void> = [];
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
    directory.cleanup();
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

      const located = getTestRepository(root);
      assert.equal(located.status, "completed");
      const allowed = () => true;
      const access = {
        root: { directory: root },
        principalId: "fixture",
        revalidate: allowed,
      };
      assert.equal(
        prepareFixtureWorkStorage(access, () =>
          registerTestRepositoryIgnore(located.capability),
        ).status,
        "ready",
      );
      const workspaceId =
        mode === "direct"
          ? "direct"
          : registerFixtureWorkspace(root, commitId, cleanupOperations);
      const tree =
        mode === "direct"
          ? root
          : path.join(
              root,
              testWorkspaceWorktreeTarget(workspaceId).relativePath,
            );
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
      const admitted = admitAuthorizedWorkAttempt(
        access,
        {
          requester: { kind: "local", principalId: access.principalId },
          kind: "task",
          taskId,
          workspaceId,
        },
        allowed,
      );
      assert.equal(admitted.status, "queued");
      const prepared = await prepareWorkspaceWorkAttempt(
        access,
        createTestRepositoryEnvironment(access.root.directory),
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
          ".crdd-tmp",
          "tmp",
          opened.recoveryId.slice("host-operation.".length),
        );
        assert.ok(fs.lstatSync(hostPath).isDirectory());
        assert.equal(prepared.observeHostRecoveryId(), opened.recoveryId);
        const mount = prepared.prepareExecutionMount();
        assert.equal(mount.status, "prepared");
        const source = bindWorkRepositorySource(mount.managementCapability);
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

/**
 * 検証用のIsolationを、試験補助のGitで作業ツリーと登録情報から作る。
 * 製品の登録入口はServerが所有するため、ここでは登録後の保存形だけを準備する。
 * @trace RFD-IT-013
 */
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
  const located = getTestRepository(root);
  assert.equal(located.status, "completed");
  assert.equal(
    prepareFixtureWorkStorage(
      {
        root: { directory: root },
        principalId: "test-owner",
        revalidate: () => true,
      },
      () => registerTestRepositoryIgnore(located.capability),
    ).status,
    "ready",
  );
  const target = testWorkspaceWorktreeTarget(workspaceId);
  assert.equal(
    createTestWorktree(located.capability, { ...target, baseCommit }).status,
    "completed",
  );
  const registration = path.dirname(path.join(root, target.relativePath));
  fs.writeFileSync(
    path.join(registration, "workspace.json"),
    `${JSON.stringify({ name: "試験用の作業領域" }, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(registration, "queue.json"), "[]\n");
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
  const policySource = bindWorkRepositorySource(host.managementCapability);
  assert.ok(policySource);
  const borrowed = readBorrowedExecutionBinding(host.managementCapability);
  assert.ok(borrowed);
  const workspace = borrowed.target.executionTree;
  assert.equal(
    workspace,
    path.join(root, testWorkspaceWorktreeTarget(workspaceId).relativePath),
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
  // 本文の複製先になり得る所在は操作の一時領域だけで、そこへ何も作らない。
  const { tmp: projectionDirectory } =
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
  const observeWorkspace = async (t: test.TestContext) => {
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
  };
  const title = `実行後workspaceの${label}は構造条件だけで判定し元Repositoryを保持する`;
  if (scenario === "junction") test(`Windows Only: ${title}`, observeWorkspace);
  else test(title, observeWorkspace);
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
      testWorkspaceWorktreeTarget(workspaceId).relativePath,
    ),
    baseCommit: head,
    head,
  };
  // 拒否された準備では操作の一時領域に何も作らない。
  const projection = owned.root;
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
