/**
 * version-control:integration:fixed-revision-and-ignoreの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility version-control:integration:fixed-revision-and-ignoreが所有する検証責務を実行する。
 * @trace RFD-IT-008
 * @level IT
 * @scope version-control、fixed-revision、repository-local-ignore、lifecycle
 * @boundary RFD-IT-008=Direct Boundary: Version Control Port→working tree・revision Observer→単一Snapshot
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  accessWorkspaceIgnore,
  readRepositorySnapshot,
  readTree,
} from "../../src/index.ts";
import {
  registerRepositoryLocalIgnore,
  writeRepositoryLocalExclude,
} from "../../src/repository/ignore.ts";
import {
  readStableFileBytes,
  resolveRepositoryGitLayout,
} from "../../src/repository/layout.ts";
import { getRepository } from "../../src/repository/location.ts";

/**
 * 全量Readerが期待byte数の後も明示的にEOFを確認する。
 * @responsibility 容量撤去で末尾追加・短読・descriptor解放の保証を失わない。
 * @trace RFD-IT-008
 * @precondition 自己生成の通常Fileとread境界の局所代役だけを使う。
 * @stimulus 正常EOF、期待サイズ後の余分byte、途中EOFを返す。
 * @observation 追加一byteの読取り要求、元理由とclose回数。
 * @oracle 正常は全量、非EOF・短読はchanged拒否し全経路でcloseする。
 * @cleanup 自己生成Rootだけを回収し、mockを復元する。
 * @boundary FileReader。Gitや外部Providerは起動しない。
 */
test("通常FileReaderは全量後のEOFと短読拒否・closeを維持する", (t) => {
  const root = createFixtureDirectory("vc-reader-eof-");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "source.txt");
  const bytes = Buffer.alloc(4097, 0x61);
  fs.writeFileSync(target, bytes);
  const originalRead = fs.readSync;
  const read = t.mock.method(fs, "readSync");
  const close = t.mock.method(fs, "closeSync");
  assert.deepEqual(readStableFileBytes(target).value, bytes);
  assert.equal(read.mock.calls.length, 2);
  const eofArguments = read.mock.calls[1]?.arguments as
    | readonly unknown[]
    | undefined;
  assert.equal(eofArguments?.[3], 1);
  assert.equal(close.mock.calls.length, 1);
  let calls = 0;
  read.mock.mockImplementation((...args: unknown[]) => {
    if (calls++ === 0)
      return originalRead(
        args[0] as number,
        args[1] as Uint8Array,
        args[2] as number,
        args[3] as number,
        args[4] as number | null,
      );
    assert.equal(args[3], 1);
    return 1;
  });
  assert.throws(
    () => readStableFileBytes(target),
    /repository_git_file_changed/u,
  );
  assert.equal(calls, 2);
  assert.equal(close.mock.calls.length, 2);
  read.mock.mockImplementation(() => 0);
  assert.throws(
    () => readStableFileBytes(target),
    /repository_git_file_changed/u,
  );
  assert.equal(close.mock.calls.length, 3);
});

/**
 * 自己生成Git試験領域をRepository内だけに作成する。
 * @responsibility 既存Suiteの一時領域を用途限定tests Rootへ閉じる。
 * @trace RFD-IT-008
 * @precondition 呼出し元が自己生成Rootの終了清掃を登録する。
 * @stimulus 用途名を接頭辞として空Directoryを作る。
 * @observation 確定した専用Rootを返す。
 * @oracle OS一時領域・本体RepositoryへGit書込みしない。
 * @cleanup 呼出し元の既存after hookが専用Rootだけを回収する。
 * @boundary RFD-IT-008=Direct Boundary: 試験→Repository-local Filesystem
 */
function createFixtureDirectory(prefix: string): string {
  const root = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
  fs.mkdirSync(root, { recursive: true });
  return fs.mkdtempSync(path.join(root, prefix));
}

/**
 * 移管したGit観測をRepository内の自己生成fixtureで検証する。
 * @responsibility Git設定・履歴・Worktreeを試験専用Rootに閉じる。
 * @trace RFD-IT-008
 * @precondition 試験だけが使うRepository-local tests Rootがある。
 * @stimulus 空Repositoryに合成File一件をCommitする。
 * @observation Gitが確定したRootとHEADを利用側へ渡す。
 * @oracle 正本Repositoryや認証領域を変更しない。
 * @cleanup 登録した終了処理が自己生成Rootだけを回収する。
 * @boundary RFD-IT-008=Direct Boundary: 試験→実Git／Filesystem
 */
function observationRepository(t: test.TestContext) {
  const testsRoot = path.resolve(
    import.meta.dirname,
    "../../../../.crdd/tests",
  );
  fs.mkdirSync(testsRoot, { recursive: true });
  const root = fs.mkdtempSync(path.join(testsRoot, "vc-revision-observation-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ["init", "--initial-branch=main"]);
  fs.writeFileSync(path.join(root, "source.txt"), "synthetic\n");
  git(root, ["add", "--", "source.txt"]);
  git(root, [
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "synthetic base",
  ]);
  return root;
}

/** 配布元を導入した場合だけGitが標準区画を適用し、利用者区画より優先する。 @trace RFD-IT-008 */
test("配布の標準除外は利用者区画の指定より優先する", (t) => {
  const root = observationRepository(t);
  const source = fs.readFileSync(
    new URL("../../../../template/gitignore.template", import.meta.url),
    "utf8",
  );
  fs.writeFileSync(
    path.join(root, ".gitignore"),
    source.replace(
      "# ---- end user ----",
      "!/.env\n*.json\n# ---- end user ----",
    ),
    { flag: "wx" },
  );
  const paths = [
    ".env",
    ".crdd/works/tasks/sample.json",
    ".crdd/config/private.json",
    ".crdd/config/ai-selection.json",
    "ordinary.json",
  ];
  const result = git(root, [
    "check-ignore",
    "-v",
    "--no-index",
    "--",
    ...paths,
  ]);
  assert.deepEqual(
    result
      .split(/\r?\n/u)
      .map((line) => line.replace(/^\.gitignore:\d+:/u, "")),
    [
      "/.env\t.env",
      "/.crdd/*\t.crdd/works/tasks/sample.json",
      "/.crdd/config/*\t.crdd/config/private.json",
      "!/.crdd/config/ai-selection.json\t.crdd/config/ai-selection.json",
      "*.json\tordinary.json",
    ],
  );
});

/** 実Gitの除外判定と利用者区画だけの編集を確認する。 @trace RFD-IT-008 */
test("作業領域の除外操作は利用者区画を編集し実Gitの根拠を返す", (t) => {
  const root = observationRepository(t);
  const repository = getRepository(root).capability;
  assert.ok(repository);
  const file = path.join(root, ".gitignore");
  const apply = (request: Parameters<typeof accessWorkspaceIgnore>[2]) =>
    accessWorkspaceIgnore(repository, "direct", request, () => true);
  assert.deepEqual(apply({ kind: "list" }), {
    status: "blocked",
    reason: "workspace_ignore_unmanaged",
  });
  const source = fs
    .readFileSync(
      new URL("../../../../template/gitignore.template", import.meta.url),
      "utf8",
    )
    .replace(
      "# ---- end user ----",
      "*.txt\n!/keep.txt\n/logs/\n!/logs/keep.txt\n# ---- end user ----",
    );
  fs.writeFileSync(file, source);
  assert.deepEqual(apply({ kind: "list" }), {
    status: "available",
    patterns: ["*.txt", "!/keep.txt", "/logs/", "!/logs/keep.txt"],
  });
  assert.deepEqual(apply({ kind: "check", path: "keep.txt" }), {
    status: "available",
    path: "keep.txt",
    ignored: false,
    match: { section: "user", line: 3, pattern: "!/keep.txt" },
    blockedByParent: null,
  });
  fs.mkdirSync(path.join(root, "logs"));
  assert.deepEqual(apply({ kind: "check", path: "logs/keep.txt" }), {
    status: "available",
    path: "logs/keep.txt",
    ignored: true,
    match: { section: "user", line: 4, pattern: "/logs/" },
    blockedByParent: "logs",
  });
  const standard = apply({ kind: "check", path: ".env" });
  assert.ok(standard.status === "available" && "ignored" in standard);
  assert.equal(standard.ignored, true);
  assert.equal(standard.match?.section, "standard");
  assert.deepEqual(apply({ kind: "add", pattern: "!/.CRDD/state/" }), {
    status: "blocked",
    reason: "workspace_ignore_protected_path",
  });
  fs.writeFileSync(`${file}.lock`, "other writer");
  assert.deepEqual(apply({ kind: "add", pattern: "/temporary/" }), {
    status: "blocked",
    reason: "lock_contended",
  });
  assert.equal(fs.readFileSync(`${file}.lock`, "utf8"), "other writer");
  fs.unlinkSync(`${file}.lock`);
  assert.deepEqual(apply({ kind: "add", pattern: "/temporary/" }), {
    status: "completed",
    changed: true,
  });
  assert.deepEqual(apply({ kind: "add", pattern: "/temporary/" }), {
    status: "completed",
    changed: false,
  });
  assert.deepEqual(apply({ kind: "remove", pattern: "/temporary/" }), {
    status: "completed",
    changed: true,
  });
  assert.equal(fs.readFileSync(file, "utf8"), source);
});

/** 除外一覧に内部の名前を載せず、カーソルを通常一覧と共用しない。 @trace RFD-IT-008 */
test("除外ツリーのカーソルは除外一覧だけで続き、内部領域は開けない", (t) => {
  const root = observationRepository(t);
  const repository = getRepository(root).capability;
  assert.ok(repository);
  fs.writeFileSync(path.join(root, ".gitignore"), "/*.ignored\n/.crdd/\n");
  fs.writeFileSync(path.join(root, "a.ignored"), "not returned");
  fs.writeFileSync(path.join(root, "z.ignored"), "not returned");
  fs.mkdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, ".crdd", "internal.txt"), "not returned");
  for (const directory of [".crdd", ".git"]) {
    assert.throws(
      () => readTree(repository, null, directory, undefined, 1),
      /repository_worktree_directory_not_found/u,
    );
  }
  const first = readTree(repository, null, "", undefined, 1);
  assert.deepEqual(
    first.entries.map((entry) => entry.path),
    ["a.ignored"],
  );
  assert.ok(first.nextCursor);
  const second = readTree(repository, null, "", first.nextCursor, 1);
  assert.deepEqual(
    second.entries.map((entry) => entry.path),
    ["z.ignored"],
  );
  assert.equal(second.nextCursor, null);
  assert.throws(
    () =>
      readTree(
        repository,
        { preparedChanges: [], workingChanges: [], unregisteredPaths: [] },
        "",
        first.nextCursor,
        1,
      ),
    /repository_worktree_cursor_invalid/u,
  );
});

/**
 * Git管理Fileを旧容量上限だけで拒否しない。
 * @trace RFD-IT-008
 * @precondition 自己生成したGit RepositoryとFileだけを使う。
 * @stimulus 1MiB超config、128KiB超exclude、4MiB超packed-refsと通常Fileを読む。
 * @observation Root・Revision・ignore出版と共通Readerの全文。
 * @oracle 内容・実体・Hashの検査を維持し量だけでunknownへ変えない。
 * @cleanup 既存after hookが今回Rootを回収する。
 */
test("Git管理情報とignoreは旧容量超でも全文を観測する", (t) => {
  const root = observationRepository(t);
  const gitDirectory = path.join(root, ".git");
  fs.appendFileSync(
    path.join(gitDirectory, "config"),
    `\n#${"c".repeat(1024 * 1024 + 1)}\n`,
  );
  fs.writeFileSync(
    path.join(gitDirectory, "info", "exclude"),
    `#${"e".repeat(128 * 1024 + 1)}\n`,
  );
  const head = git(root, ["rev-parse", "HEAD"]);
  fs.writeFileSync(
    path.join(gitDirectory, "packed-refs"),
    `# pack-refs with: peeled fully-peeled sorted\n#${"p".repeat(4 * 1024 * 1024 + 1)}\n${head} refs/heads/main\n`,
  );
  fs.unlinkSync(path.join(gitDirectory, "refs", "heads", "main"));
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  assert.equal(
    readRepositorySnapshot(verified.capability)?.revisionIdentity,
    head,
  );
  const entry = `${"segment/".repeat(150)}runtime/`;
  assert.equal(
    registerRepositoryLocalIgnore(verified.capability, entry).status,
    "registered",
  );
  assert.ok(
    fs
      .readFileSync(path.join(gitDirectory, "info", "exclude"), "utf8")
      .endsWith(`${entry}\n`),
  );
  const target = path.join(root, "large-reader.txt");
  const bytes = Buffer.alloc(4 * 1024 * 1024 + 1, 0x61);
  fs.writeFileSync(target, bytes);
  assert.deepEqual(readStableFileBytes(target).value, bytes);
  assert.throws(() =>
    registerRepositoryLocalIgnore(verified.capability, "../outside"),
  );
});

/**
 * 不正入力をGit観測候補へ補完しない。
 * @responsibility 既存null契約と非文字列・相対Path拒否を維持する。
 * @trace RFD-IT-008
 * @precondition 正式Repositoryを指さない合成入力だけを使う。
 * @stimulus 二つの公開観測へ不正入力を渡す。
 * @observation 戻り値を比較する。
 * @oracle 全入力がnullになる。
 * @cleanup N/A: 生成物なし。
 * @boundary RFD-IT-008=N/A: 公開観測の入力拒否
 */
test("Repository候補観測は不正Rootをnullで拒否する", () => {
  for (const value of [null, {}, 1, "", "relative", "C:\\invalid\u0000root"]) {
    assert.equal(readRepositorySnapshot(getRepository(value).capability), null);
  }
});

/**
 * 現在HEAD／Treeと実体Identityを同じ実Gitへ結合する。
 * @responsibility dirty・stage・未追跡をHEAD変更と誤認しない。
 * @trace RFD-IT-008
 * @precondition 合成Repositoryに一つの確定Commitがある。
 * @stimulus 二観測の後にdirty・stage・未追跡Fileを追加する。
 * @observation HEAD／Tree／実体HashとGit indexを読取る。
 * @oracle 観測は同じHEAD／Tree／Identityで、作業内容を変更しない。
 * @cleanup 自己生成Rootを終了処理で回収する。
 * @boundary RFD-IT-008=Direct Boundary: 公開観測→実Git管理情報
 */
test("Repository候補観測はHEADとTreeを結合し既存作業を変更しない", (t) => {
  const root = observationRepository(t);
  const before = readRepositorySnapshot(getRepository(root).capability);
  assert.ok(before);
  assert.equal(before.revisionIdentity, git(root, ["rev-parse", "HEAD"]));
  assert.equal(
    before.snapshotIdentity,
    git(root, ["rev-parse", "HEAD^{tree}"]),
  );
  assert.equal(before.repositoryForm, "primary");
  assert.equal(before.repositoryPathReported, false);
  fs.writeFileSync(path.join(root, "source.txt"), "staged\n");
  git(root, ["add", "--", "source.txt"]);
  fs.writeFileSync(path.join(root, "source.txt"), "dirty\n");
  fs.writeFileSync(path.join(root, "untracked.txt"), "untracked\n");
  const status = git(root, ["status", "--porcelain=v1"]);
  assert.deepEqual(
    readRepositorySnapshot(getRepository(root).capability),
    before,
  );
  assert.equal(
    readRepositorySnapshot(getRepository(root).capability)?.snapshotIdentity,
    before.snapshotIdentity,
  );
  assert.equal(git(root, ["status", "--porcelain=v1"]), status);
  assert.equal(JSON.stringify(before).includes(root), false);
});

/**
 * Linked Worktreeの共通Repositoryと個別実体を区別する。
 * @responsibility 共有Git Identityと実行TreeのIdentityを混同しない。
 * @trace RFD-IT-008
 * @precondition 自己生成の通常Repositoryがある。
 * @stimulus 同じCommitからLinked Worktreeを一件作る。
 * @observation 両Rootの候補を比較する。
 * @oracle Logical Identityは同じ、Instance Identityは異なりHEAD／Treeは同じ。
 * @cleanup 自己生成Root配下のWorktreeとGit管理領域を一緒に回収する。
 * @boundary RFD-IT-008=Direct Boundary: 公開観測→実Linked Worktree
 */
test("Repository候補観測はLinked Worktreeの個別実体を区別する", (t) => {
  const root = observationRepository(t);
  const linked = path.join(root, "linked");
  git(root, ["worktree", "add", "--detach", linked, "HEAD"]);
  const primary = readRepositorySnapshot(getRepository(root).capability);
  const observed = readRepositorySnapshot(getRepository(linked).capability);
  assert.ok(primary);
  assert.ok(observed);
  assert.equal(observed.repositoryForm, "linked");
  assert.equal(observed.repositoryIdentity, primary.repositoryIdentity);
  assert.notEqual(
    observed.repositoryInstanceIdentity,
    primary.repositoryInstanceIdentity,
  );
  assert.equal(observed.revisionIdentity, primary.revisionIdentity);
  assert.equal(observed.snapshotIdentity, primary.snapshotIdentity);
});

/**
 * HEADとCommit Objectの破損を候補成功へ補完しない。
 * @responsibility 一部のGit観測成立だけで上位Identityを返さない。
 * @trace RFD-IT-008
 * @precondition 自己生成の確定Repositoryがある。
 * @stimulus HEADを不正化し、次に存在しないCommitを指すHEADへ変える。
 * @observation 二つの公開候補観測を実行する。
 * @oracle どちらもnull。既知HEADだけからTreeを推測しない。
 * @cleanup 自己生成Rootを終了処理で回収する。
 * @boundary RFD-IT-008=Direct Boundary: 公開観測→破損Git管理情報
 */
test("Repository候補観測は不正HEADと欠測Commitを拒否する", (t) => {
  const root = observationRepository(t);
  const headPath = path.join(root, ".git", "HEAD");
  const head = fs.readFileSync(headPath);
  fs.writeFileSync(headPath, "invalid\n");
  assert.equal(readRepositorySnapshot(getRepository(root).capability), null);
  fs.writeFileSync(headPath, head);
  const commit = git(root, ["rev-parse", "HEAD"]);
  const missingCommit = "f".repeat(40);
  assert.notEqual(commit, missingCommit);
  fs.writeFileSync(headPath, `${missingCommit}\n`);
  assert.equal(readRepositorySnapshot(getRepository(root).capability), null);
});

for (const mode of ["head", "root"] as const) {
  /**
   * 一つのSnapshot取得中に実体を変更し、混在した成功を拒否する。
   * @responsibility 前後HEADと最終Root再確認の省略を実Filesystemの反例で検出する。
   * @trace RFD-IT-008
   * @precondition 自己生成Repositoryと同内容の交換用Rootだけを使用する。
   * @stimulus 中央Commit Object読取り後のHEAD変更、又は後HEAD読取り後のRoot交換。
   * @observation 故障注入到達、同じ呼出しのnull、元Root復元後の正常取得。
   * @oracle 元実体と別改訂又は別Rootを混在させたSnapshotを返さない。
   * @cleanup 差替えたFS関数を戻し、所有Rootを復元して交換用Directoryも回収する。
   * @boundary 実Git ObjectとFilesystem。外部AI・Dockerなし。
   */
  test("Snapshot取得中の" + mode + "変更を拒否する", (t) => {
    const root = observationRepository(t);
    const first = git(root, ["rev-parse", "HEAD"]);
    fs.writeFileSync(path.join(root, "source.txt"), "second\n");
    git(root, ["add", "--", "source.txt"]);
    git(root, [
      "-c",
      "user.name=CRDD Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "second",
    ]);
    const second = git(root, ["rev-parse", "HEAD"]);
    const ref = path.join(root, ".git", "refs", "heads", "main");
    fs.writeFileSync(ref, first + "\n");
    const capability = getRepository(root).capability;
    assert.ok(capability);
    const replacement = root + "-replacement";
    const prior = root + "-prior";
    if (mode === "root") fs.cpSync(root, replacement, { recursive: true });
    const object = path.join(
      root,
      ".git",
      "objects",
      first.slice(0, 2),
      first.slice(2),
    );
    const open = fs.openSync,
      close = fs.closeSync;
    const tracked = new Map<number, "object" | "head">();
    let revisionReads = 0,
      injected = false;
    fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
      const handle = Reflect.apply(open, fs, args);
      if (args[0] === object) tracked.set(handle, "object");
      if (
        args[0] === path.join(root, ".git", "HEAD") &&
        new Error().stack?.includes("at readRevision (")
      )
        tracked.set(handle, "head");
      return handle;
    }) as typeof fs.openSync;
    fs.closeSync = (handle) => {
      close(handle);
      const kind = tracked.get(handle);
      tracked.delete(handle);
      if (kind === "head") revisionReads++;
      if (
        !injected &&
        ((mode === "head" && kind === "object") ||
          (mode === "root" && kind === "head" && revisionReads === 2))
      ) {
        injected = true;
        if (mode === "head") fs.writeFileSync(ref, second + "\n");
        else {
          fs.renameSync(root, prior);
          fs.renameSync(replacement, root);
        }
      }
    };
    try {
      assert.equal(readRepositorySnapshot(capability), null);
      assert.equal(injected, true);
    } finally {
      fs.openSync = open;
      fs.closeSync = close;
      if (mode === "head") fs.writeFileSync(ref, first + "\n");
      if (mode === "root") {
        if (fs.existsSync(prior)) {
          fs.rmSync(root, { recursive: true });
          fs.renameSync(prior, root);
        }
        if (fs.existsSync(replacement))
          fs.rmSync(replacement, { recursive: true });
      }
    }
    assert.equal(readRepositorySnapshot(capability)?.revisionIdentity, first);
  });
}

/**
 * gitのTest準備責務を実行する。
 *
 * @responsibility gitがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-008
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus gitを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
function git(root: string, commandArguments: readonly string[]): string {
  return execFileSync("git", ["-C", root, ...commandArguments], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}

/**
 * repositoryのTest準備責務を実行する。
 *
 * @responsibility repositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-008
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus repositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
function repository(t: test.TestContext): string {
  const root = createFixtureDirectory("crdd-vc-revision-");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ["init"]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, "tracked.txt"), "fixed\n", "utf8");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "fixed"]);
  return root;
}

/**
 * 現在の固定Revision Identityは未Commit変更に依存しないを検証する。
 *
 * @responsibility 現在の固定Revision Identityは未Commit変更に依存しないの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 現在の固定Revision Identityは未Commit変更に依存しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("現在の固定Revision Identityは未Commit変更に依存しない", (t) => {
  const root = repository(t);
  const revision = git(root, ["rev-parse", "HEAD"]);
  fs.writeFileSync(path.join(root, "tracked.txt"), "working\n", "utf8");
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const identity = readRepositorySnapshot(verified.capability);
  assert.equal(identity?.revisionIdentity, revision);
  assert.equal(identity?.repositoryForm, "primary");
  assert.equal(JSON.stringify(identity).includes(root), false);
});

/**
 * Repository-local ignore登録は原子的・冪等でreadbackされるを検証する。
 *
 * @responsibility Repository-local ignore登録は原子的・冪等でreadbackされるの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository-local ignore登録は原子的・冪等でreadbackされるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository-local ignore登録は原子的・冪等でreadbackされる", (t) => {
  const root = repository(t);
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const first = registerRepositoryLocalIgnore(verified.capability, ".crdd/");
  const exclude = path.join(root, ".git", "info", "exclude");
  const open = fs.openSync;
  let excludeOpens = 0;
  const probe = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === exclude) excludeOpens++;
      return Reflect.apply(open, fs, args);
    },
  );
  let second: typeof first;
  try {
    second = registerRepositoryLocalIgnore(verified.capability, ".crdd/");
  } finally {
    probe.mock.restore();
  }
  assert.equal(first.status, "registered");
  assert.equal(second.status, "registered");
  if (first.status !== "registered" || second.status !== "registered") return;
  assert.equal(first.changed, true);
  assert.equal(second.changed, false);
  assert.equal(excludeOpens, 1);
  assert.equal(first.effectIssued, true);
  assert.equal(first.effectConfirmation, "confirmed");
  assert.notEqual(first.beforeContentIdentity, first.afterContentIdentity);
  assert.equal(second.beforeContentIdentity, second.afterContentIdentity);
  assert.match(
    fs.readFileSync(path.join(root, ".git", "info", "exclude"), "utf8"),
    /^\.crdd\/$/mu,
  );
});

/**
 * Repository-local ignoreは失敗段階ごとにEffectと後始末を区別するを検証する。
 *
 * @responsibility Repository-local ignoreは失敗段階ごとにEffectと後始末を区別するの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository-local ignoreは失敗段階ごとにEffectと後始末を区別するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository-local ignoreは失敗段階ごとにEffectと後始末を区別する", async (t) => {
  const phases = [
    "lock_open",
    "write",
    "fsync",
    "close",
    "rename",
    "post_rename_readback",
    "post_readback",
  ] as const;
  for (const phase of phases) {
    await t.test(phase, () => {
      const root = repository(t);
      const verified = getRepository(root);
      assert.equal(verified.status, "completed");
      if (verified.status !== "completed") return;
      const result = writeRepositoryLocalExclude(
        resolveRepositoryGitLayout(root),
        ".crdd/",
        (current) => {
          if (current === phase) throw new Error("synthetic_phase_failure");
        },
      );
      assert.equal(result.status, "blocked");
      if (result.status !== "blocked") return;
      const isAfterRename =
        phase === "post_rename_readback" || phase === "post_readback";
      assert.equal(result.effectIssued, isAfterRename);
      assert.equal(
        result.effectConfirmation,
        isAfterRename ? "unknown" : "not_issued",
      );
      assert.equal(result.cleanupConfirmed, true);
    });
  }
});

/**
 * Repository-local ignoreは競合Writerを未変更として扱わないを検証する。
 *
 * @responsibility Repository-local ignoreは競合Writerを未変更として扱わないの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository-local ignoreは競合Writerを未変更として扱わないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository-local ignoreは競合Writerを未変更として扱わない", (t) => {
  const root = repository(t);
  const lockPath = path.join(
    root,
    ".git",
    "info",
    ".crdd-runtime-exclude.lock",
  );
  fs.writeFileSync(lockPath, "other-writer\n", "utf8");
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const result = registerRepositoryLocalIgnore(verified.capability, ".crdd/");
  assert.equal(result.status, "blocked");
  if (result.status !== "blocked") return;
  assert.equal(result.effectIssued, false);
  assert.equal(result.effectConfirmation, "not_issued");
  assert.equal(result.retryAllowed, true);
  assert.equal(fs.readFileSync(lockPath, "utf8"), "other-writer\n");
});

/**
 * Repository-local ignoreは二つの実Process競合後も内容と再入場を保つを検証する。
 *
 * @responsibility Repository-local ignoreは二つの実Process競合後も内容と再入場を保つの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository-local ignoreは二つの実Process競合後も内容と再入場を保つの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository-local ignoreは二つの実Process競合後も内容と再入場を保つ", async (t) => {
  const root = repository(t);
  const exchange = createFixtureDirectory("crdd-vc-writers-");
  t.after(() => fs.rmSync(exchange, { recursive: true, force: true }));
  const startPath = path.join(exchange, "start");
  const fixture = path.resolve(
    import.meta.dirname,
    "../fixtures/repository-ignore-writer.ts",
  );
  const childProcesses = [".crdd/", "fixture-output/"].map((entry, index) => {
    const readyPath = path.join(exchange, `ready-${index}`);
    const resultPath = path.join(exchange, `result-${index}.json`);
    return Object.freeze({
      entry,
      readyPath,
      resultPath,
      child: spawn(
        process.execPath,
        [fixture, root, entry, readyPath, startPath, resultPath],
        { stdio: "ignore", windowsHide: true },
      ),
    });
  });
  const deadline = Date.now() + 10_000;
  while (!childProcesses.every(({ readyPath }) => fs.existsSync(readyPath))) {
    if (Date.now() >= deadline) throw new Error("writer_ready_timeout");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  fs.writeFileSync(startPath, "start\n", { flag: "wx" });
  await Promise.all(
    childProcesses.map(
      ({ child }) =>
        new Promise<void>((resolve, reject) => {
          child.once("error", reject);
          child.once("exit", (code) =>
            code === 0
              ? resolve()
              : reject(new Error(`writer_exit_${String(code)}`)),
          );
        }),
    ),
  );
  const results = childProcesses.map(({ resultPath }) =>
    JSON.parse(fs.readFileSync(resultPath, "utf8")),
  );
  assert.equal(
    results.filter((result) => result.status === "completed").length,
    1,
  );
  assert.equal(
    results.filter((result) => result.status === "blocked").length,
    1,
  );
  const blockedIndex = results.findIndex(
    (result) => result.status === "blocked",
  );
  assert.notEqual(blockedIndex, -1);
  const blockedWriter = childProcesses[blockedIndex];
  if (!blockedWriter) return;
  const retry = writeRepositoryLocalExclude(
    resolveRepositoryGitLayout(root),
    blockedWriter.entry,
  );
  assert.equal(retry.status, "completed");
  const content = fs.readFileSync(
    path.join(root, ".git", "info", "exclude"),
    "utf8",
  );
  assert.match(content, /^\.crdd\/$/mu);
  assert.match(content, /^fixture-output\/$/mu);
  assert.equal(
    fs.existsSync(
      path.join(root, ".git", "info", ".crdd-runtime-exclude.lock"),
    ),
    false,
  );
});

/**
 * linked worktreeからのRepository-local ignoreは共有common directoryへ一度だけ登録するを検証する。
 *
 * @responsibility linked worktreeからのRepository-local ignoreは共有common directoryへ一度だけ登録するの合否判定を所有する。
 * @trace RFD-IT-008
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus linked worktreeからのRepository-local ignoreは共有common directoryへ一度だけ登録するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("linked worktreeからのRepository-local ignoreは共有common directoryへ一度だけ登録する", (t) => {
  const root = createFixtureDirectory("crdd-vc-linked-main-");
  const linked = createFixtureDirectory("crdd-vc-linked-");
  fs.rmSync(linked, { recursive: true });
  git(root, ["init"]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, "tracked.txt"), "fixed\n", "utf8");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "fixed"]);
  t.after(() => {
    try {
      git(root, ["worktree", "remove", "--force", linked]);
    } catch {
      // The outer temporary repository cleanup is the final fallback.
    }
    fs.rmSync(linked, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });
  git(root, ["worktree", "add", "-b", "linked-ignore", linked]);
  const verified = getRepository(linked);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const result = registerRepositoryLocalIgnore(verified.capability, ".crdd/");
  assert.equal(result.status, "registered");
  assert.match(
    fs.readFileSync(path.join(root, ".git", "info", "exclude"), "utf8"),
    /^\.crdd\/$/mu,
  );
});
