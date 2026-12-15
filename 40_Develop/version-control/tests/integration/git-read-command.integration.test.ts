/**
 * 共通Git読取りとStageの外部処理抑止を実Gitで確認する。
 * @packageDocumentation
 * @responsibility 合成Repositoryの発火対照、元index不変、親環境注入とliteral Pathを検証する。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @level IT
 * @scope diff／ls-files読取りと通常Stage。Docker・実AI・全Git操作は対象外。
 * @boundary Repository-local合成物→実Git子Process。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { devNull } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runGitReadCommand, readRepositoryEntries } from "../../src/read.ts";
import {
  type ChangesCommitRequest,
  type ChangesResult,
  commitChanges,
  type FileReadRequest,
  type PathsRequest,
  readCommitDiff,
  readCommitMergeBase,
  readFile,
  readTree,
  unstagePaths,
  type WorkingFile,
} from "../../src/index.ts";
import { readWorkspaceStagingDiff } from "../../src/diff.ts";
import {
  getRepository,
  getRepositoryFromWorkingDirectory,
} from "../../src/location.ts";
import { readWorkingChanges, stagePaths } from "../../src/stage.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const repository = path.resolve(
  fileURLToPath(new URL("../../../..", import.meta.url)),
);
const emptyConfig = process.platform === "win32" ? "NUL" : devNull;

/**
 * 表示と現在File読取りの旧容量上限を超える正常内容を確認する。
 * @responsibility 容量で切詰め・拒否せず、現在内容とCommit差分を区別する。
 * @trace RFD-IT-005 RFD-IT-008
 * @precondition Repository-localの自己生成Repositoryだけを使う。
 * @stimulus 1MiB超の通常Fileと2MiB超の差分を公開入口で読む。
 * @observation 全内容、差分末尾、返却fieldと元HEAD。
 * @oracle 全内容が返り、旧切詰めfieldを公開しない。
 * @cleanup 自己生成Rootの実体と範囲を確認して回収する。
 * @boundary 実Gitと通常File。Git ObjectとHTTP・MCPの容量契約は扱わない。
 */
test("現在Fileと差分表示は旧容量上限だけで拒否・切詰めしない", (t) => {
  const area = createRepositoryTestDirectory("vc-display-capacity-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init", "--initial-branch=main", "--template="]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  const content = "a".repeat(1024 * 1024 + 1);
  fs.writeFileSync(path.join(root, "large.txt"), content);
  fs.writeFileSync(path.join(root, "patch.txt"), "base\n");
  git(root, ["add", "--", "large.txt", "patch.txt"]);
  git(root, ["commit", "-m", "base"]);
  const base = git(root, ["rev-parse", "HEAD"]).trim();
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") throw Error("fixture_root_invalid");
  const read = readFile(verified.capability, { path: "large.txt" });
  assert.equal(read.content, content);
  assert.equal(Object.hasOwn(read, "truncated"), false);
  const patchContent = `${"changed content for the entire selected file\n".repeat(50_000)}TAIL-CAPACITY\n`;
  fs.writeFileSync(path.join(root, "patch.txt"), patchContent);
  const diff = readWorkspaceStagingDiff(verified.capability, "patch.txt");
  assert.ok(Buffer.byteLength(diff.unstagedPatch) > 2 * 1024 * 1024);
  assert.ok(diff.unstagedPatch.includes("TAIL-CAPACITY"));
  assert.equal(Object.hasOwn(diff, "preparedTruncated"), false);
  assert.equal(Object.hasOwn(diff, "workingTruncated"), false);
  git(root, ["add", "--", "patch.txt"]);
  const staged = readWorkspaceStagingDiff(verified.capability, "patch.txt");
  assert.equal(staged.stagedPatch, diff.unstagedPatch);
  assert.equal(staged.unstagedPatch, "");
  git(root, ["commit", "-m", "changed"]);
  const commitId = git(root, ["rev-parse", "HEAD"]).trim();
  const committed = readCommitDiff(verified.capability, {
    baseCommit: base,
    commitId,
    path: "patch.txt",
  });
  assert.equal(committed.patch, diff.unstagedPatch);
  assert.deepEqual(committed.changedPaths, ["patch.txt"]);
  assert.equal(Object.hasOwn(committed, "truncated"), false);
  const config = path.join(root, ".git", "config");
  const plain = fs.readFileSync(config);
  const calls: string[][] = [];
  let replaceConfig = false;
  const spawn = childProcess.spawnSync;
  const track = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      if (
        /^git(?:\.exe)?$/iu.test(path.basename(args[0])) &&
        Array.isArray(args[1])
      ) {
        if (process.platform === "win32") {
          assert.ok(path.isAbsolute(args[0]));
          const relative = path.relative(root, args[0]);
          assert.ok(
            path.isAbsolute(relative) || relative.startsWith(`..${path.sep}`),
          );
        }
        calls.push(args[1]);
      }
      const result = Reflect.apply(spawn, childProcess, args);
      if (replaceConfig && args[1]?.includes("--is-ancestor"))
        fs.unlinkSync(config);
      return result;
    },
  );
  syncBuiltinESMExports();
  try {
    assert.deepEqual(
      readCommitDiff(verified.capability, {
        baseCommit: base,
        commitId,
        path: "patch.txt",
      }),
      committed,
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0]?.includes("diff"));
    fs.appendFileSync(config, '\n[filter "synthetic"]\nclean = not-used\n');
    calls.length = 0;
    assert.throws(
      () =>
        readCommitDiff(verified.capability, {
          baseCommit: base,
          commitId,
          path: "patch.txt",
        }),
      /repository_worktree_observation_failed/u,
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0]?.includes("config"));
    assert.ok(!calls[0]?.includes("diff"));
    fs.writeFileSync(config, plain);
    replaceConfig = true;
    calls.length = 0;
    assert.throws(
      () =>
        readCommitDiff(verified.capability, {
          baseCommit: base,
          commitId,
          expectedAncestor: base,
          path: "patch.txt",
        }),
      { message: "repository_worktree_observation_failed" },
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0]?.includes("--is-ancestor"));
  } finally {
    track.mock.restore();
    syncBuiltinESMExports();
    fs.writeFileSync(config, plain);
  }
  const name = "日本語 file.bin";
  fs.writeFileSync(path.join(root, name), Buffer.from([0, 5, 240, 0]));
  fs.rmSync(path.join(root, "patch.txt"));
  git(root, ["add", "-A"]);
  git(root, ["commit", "-m", "binary and deletion"]);
  const next = git(root, ["rev-parse", "HEAD"]);
  assert.equal(
    readCommitMergeBase(verified.capability, commitId, next),
    commitId,
  );
  assert.throws(
    () => readCommitMergeBase(verified.capability, "not-an-object", next),
    /commit_diff_input_invalid/u,
  );
  const changes = readCommitDiff(verified.capability, {
    baseCommit: commitId,
    commitId: next,
  });
  const list = readCommitDiff(verified.capability, {
    baseCommit: commitId,
    commitId: next,
    pathsOnly: true,
  });
  assert.deepEqual(changes.changedPaths, list.changedPaths);
  assert.deepEqual(changes.changedPaths, ["patch.txt", name]);
  assert.equal(
    changes.patch.trim(),
    git(root, [
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      "--no-renames",
      commitId,
      next,
      "--",
    ]),
  );
  const binary = readCommitDiff(verified.capability, {
    baseCommit: commitId,
    commitId: next,
    path: name,
  });
  assert.deepEqual(binary.changedPaths, [name]);
  assert.equal(binary.binary, true);
  const unchanged = readCommitDiff(verified.capability, {
    baseCommit: commitId,
    commitId: next,
    path: "large.txt",
  });
  assert.deepEqual(unchanged.changedPaths, []);
  assert.equal(unchanged.patch, "");
});

/**
 * 省略BaseでもHEAD・Object形式・安定読取りの拒否条件を維持する。
 * @responsibility HEADなし、不正OID幅、読取り中の内容差替えを拒否する。
 * @trace RFD-IT-005 RFD-IT-008
 * @precondition 試験専用の新規Repositoryを使う。
 * @stimulus SHA-1の内容差替えと、未対応SHA-256の入口拒否を対照する。
 * @observation 公開読取り結果・拒否理由・故障注入到達。
 * @oracle 誤形式や差替えを成功へ変換しない。
 * @cleanup 生成fixtureと試験内の関数差替えを回収する。
 * @boundary ローカル実Gitと試験内FS故障だけを使う。
 */
test("省略Baseの安定読取りと未対応Object形式の入口拒否を維持する", (t) => {
  const area = createRepositoryTestDirectory("vc-file-base-");
  const fixture = area.path;
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
    area.cleanup();
  });
  for (const format of ["sha1", "sha256"] as const) {
    const root = path.join(fixture, format);
    fs.mkdirSync(root);
    git(root, [
      "init",
      `--object-format=${format}`,
      "--initial-branch=main",
      "--template=",
    ]);
    git(root, ["config", "user.name", "CRDD Test"]);
    git(root, ["config", "user.email", "test@example.invalid"]);
    fs.writeFileSync(path.join(root, "file.txt"), "base\n");
    const unborn = getRepository(root);
    if (unborn.status === "completed") {
      assert.throws(
        () => readFile(unborn.capability, { path: "file.txt" }),
        /repository_file_worktree_mismatch/u,
      );
    } else {
      assert.equal(unborn.capability, null);
    }
    git(root, ["add", "."]);
    git(root, ["commit", "-qm", "base"]);
    if (format === "sha256") {
      assert.deepEqual(getRepository(root), {
        status: "blocked",
        reason: "repository_object_format_unsupported",
        capability: null,
        objectFormat: "sha256",
      });
      // 形式とRevision幅の不整合を、未対応形式の確定診断へ変換しない。
      fs.writeFileSync(path.join(root, ".git", "HEAD"), `${"a".repeat(40)}\n`);
      assert.deepEqual(getRepository(root), {
        status: "blocked",
        reason: "repository_root_invalid",
        capability: null,
      });
      continue;
    }
    const capability = repositoryTarget(root);
    const head = git(root, ["rev-parse", "HEAD"]);
    assert.equal(readFile(capability, { path: "file.txt" }).baseCommit, head);
    const wrong = "a".repeat(64);
    assert.throws(
      () => readFile(capability, { path: "file.txt", baseCommit: wrong }),
      /repository_file_input_invalid/u,
    );
    let injected = false;
    childProcess.spawnSync = ((
      ...args: Parameters<typeof childProcess.spawnSync>
    ) => {
      const result = original(...args);
      if (!injected && Array.isArray(args[1]) && args[1].includes("diff")) {
        injected = true;
        fs.writeFileSync(path.join(root, "file.txt"), "changed\n");
      }
      return result;
    }) as typeof childProcess.spawnSync;
    syncBuiltinESMExports();
    assert.throws(
      () => readFile(capability, { path: "file.txt" }),
      /repository_file_content_changed/u,
    );
    assert.equal(injected, true);
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  }
});

/**
 * 公開型で現在内容を読み、Main／LinkedのHEAD・Index・File分離を実Gitで対照する。
 * @responsibility 省略Baseと明示Base、各Worktreeの読取り・Stage・Commit対象を確認する。
 * @trace RFD-IT-005 RFD-IT-008 RFD-IT-014
 * @precondition 自己生成Repositoryだけを使用する。
 * @stimulus 異なるHEAD、Index、作業内容を両側へ設定して公開操作を発行する。
 * @observation 実GitのHEAD・Index Tree・作業Fileと公開結果。
 * @oracle 反対側は不変、比較基準は対象HEADまたは明示Baseと一致する。
 * @cleanup この試験が生成したfixtureのみafterで回収する。
 * @boundary 外部AI・Docker・既存保持物を使わないローカル実Git。
 */
test("公開File読取りとIndex操作はMain／Linkedで同じ契約を守る", (t) => {
  const area = createRepositoryTestDirectory("vc-main-linked-");
  const fixture = area.path;
  t.after(area.cleanup);
  const main = path.join(fixture, "main");
  const linked = path.join(fixture, "linked");
  fs.mkdirSync(main);
  git(main, ["init", "--initial-branch=main", "--template="]);
  git(main, ["config", "user.name", "CRDD Test"]);
  git(main, ["config", "user.email", "test@example.invalid"]);
  git(main, ["config", "commit.gpgSign", "false"]);
  git(main, ["config", "core.hooksPath", emptyConfig]);
  fs.writeFileSync(path.join(main, "same.txt"), "base\n");
  git(main, ["add", "."]);
  git(main, ["commit", "-qm", "base"]);
  const base = git(main, ["rev-parse", "HEAD"]);
  git(main, ["worktree", "add", "-b", "linked", linked]);
  fs.writeFileSync(path.join(linked, "same.txt"), "linked head\n");
  git(linked, ["add", "."]);
  git(linked, ["commit", "-qm", "linked head"]);
  for (const [root, label] of [
    [main, "main"],
    [linked, "linked"],
  ] as const) {
    fs.writeFileSync(path.join(root, "same.txt"), `${label} index\n`);
    git(root, ["add", "."]);
    fs.writeFileSync(path.join(root, "same.txt"), `${label} working\n`);
  }
  for (const [root, other, label] of [
    [main, linked, "main"],
    [linked, main, "linked"],
  ] as const) {
    const capability = repositoryTarget(root);
    const otherBefore = [
      git(other, ["rev-parse", "HEAD"]),
      git(other, ["write-tree"]),
      fs.readFileSync(path.join(other, "same.txt"), "utf8"),
    ];
    const head = git(root, ["rev-parse", "HEAD"]);
    const request: FileReadRequest = { path: "same.txt" };
    const current: WorkingFile = readFile(capability, request);
    assert.equal(current.baseCommit, head);
    assert.equal(current.head, head);
    assert.equal(current.content, `${label} working\n`);
    assert.deepEqual(
      readFile(capability, { ...request, baseCommit: undefined }),
      current,
    );
    const explicit = readFile(capability, { ...request, baseCommit: base });
    assert.equal(explicit.baseCommit, base);
    assert.match(explicit.patch, /-base/u);
    const changes = readWorkingChanges(capability, head);
    assert.ok(changes.changedPaths.includes("same.txt"));
    assert.match(
      JSON.stringify(readTree(capability, changes, "", null, 100)),
      /same.txt/u,
    );
    assert.match(
      JSON.stringify(readWorkspaceStagingDiff(capability, "same.txt")),
      new RegExp(`${label} working`, "u"),
    );
    assert.throws(
      () => readFile(capability, { path: "same.txt", baseCommit: "bad" }),
      /repository_file_input_invalid/u,
    );
    assert.throws(
      () => readFile(capability, { path: "../same.txt" }),
      /repository_file_input_invalid/u,
    );
    const paths: PathsRequest = { paths: ["same.txt"] };
    const unstaged: ChangesResult = unstagePaths(capability, paths, () => true);
    assert.equal(unstaged.status, "completed");
    assert.equal(git(root, ["diff", "--cached", "--name-only"]), "");
    assert.equal(
      stagePaths(capability, paths, {
        authorize: () => true,
        containsSecret: () => false,
      }).status,
      "completed",
    );
    assert.equal(git(root, ["show", ":same.txt"]), `${label} working`);
    const commit: ChangesCommitRequest = { message: `${label} local` };
    assert.equal(
      commitChanges(capability, commit, () => true).status,
      "completed",
    );
    assert.notEqual(git(root, ["rev-parse", "HEAD"]), head);
    assert.deepEqual(
      [
        git(other, ["rev-parse", "HEAD"]),
        git(other, ["write-tree"]),
        fs.readFileSync(path.join(other, "same.txt"), "utf8"),
      ],
      otherBefore,
    );
    fs.writeFileSync(path.join(root, "same.txt"), Buffer.from([0, 1, 2]));
    assert.equal(readFile(capability, request).binary, true);
    fs.unlinkSync(path.join(root, "same.txt"));
    const deleted = readFile(capability, request);
    assert.equal(deleted.content, null);
    assert.equal(deleted.selection.blobId, null);
    fs.writeFileSync(path.join(root, "same.txt"), `${label} working\n`);
  }
  const linkedCapability = repositoryTarget(linked);
  const linkedHead = git(linked, ["rev-parse", "HEAD"]);
  const linkedMarker = path.join(linked, ".git");
  const savedLinkedMarker = path.join(linked, "git-marker-before-observation");
  const spawn = childProcess.spawnSync;
  for (const change of ["head", "lock"] as const) {
    let injected = false;
    const probe = t.mock.method(
      childProcess,
      "spawnSync",
      (...args: Parameters<typeof spawn>) => {
        const result = Reflect.apply(spawn, childProcess, args);
        if (!injected && Array.isArray(args[1]) && args[1].includes("diff")) {
          injected = true;
          if (change === "head")
            git(linked, ["update-ref", "refs/heads/linked", base, linkedHead]);
          else git(main, ["worktree", "lock", linked]);
        }
        return result;
      },
    );
    syncBuiltinESMExports();
    try {
      assert.throws(
        () => readFile(linkedCapability, { path: "same.txt" }),
        /repository_file_worktree_mismatch/u,
      );
      assert.equal(injected, true);
    } finally {
      probe.mock.restore();
      syncBuiltinESMExports();
      if (injected) {
        if (change === "head")
          git(linked, ["update-ref", "refs/heads/linked", linkedHead, base]);
        else git(main, ["worktree", "unlock", linked]);
      }
    }
  }
  const commands: string[] = [];
  let markerMoved = false;
  let replacementCreated = false;
  const changedLayout = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const result = Reflect.apply(spawn, childProcess, args);
      if (Array.isArray(args[1])) {
        if (args[1].includes("diff")) commands.push("diff");
        if (args[1].includes("for-each-ref")) {
          commands.push("for-each-ref");
          fs.renameSync(linkedMarker, savedLinkedMarker);
          markerMoved = true;
          fs.writeFileSync(
            linkedMarker,
            `gitdir: ${path.join(main, ".git")}\n`,
            { flag: "wx" },
          );
          replacementCreated = true;
        }
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  try {
    assert.throws(
      () => readFile(linkedCapability, { path: "same.txt" }),
      /worktree_repository_invalid/u,
    );
    assert.deepEqual(commands, ["for-each-ref"]);
  } finally {
    changedLayout.mock.restore();
    syncBuiltinESMExports();
    if (replacementCreated) fs.unlinkSync(linkedMarker);
    if (markerMoved) fs.renameSync(savedLinkedMarker, linkedMarker);
  }
  const mainCapability = repositoryTarget(main);
  const mainHead = git(main, ["rev-parse", "HEAD"]);
  const tree = git(main, ["rev-parse", `${mainHead}^{tree}`]);
  const headFile = path.join(main, ".git", "HEAD");
  const branchFile = path.join(main, ".git", "refs", "heads", "main");
  const headBytes = fs.readFileSync(headFile);
  const branchBytes = fs.readFileSync(branchFile);
  const request = { path: "same.txt", baseCommit: base };
  try {
    fs.writeFileSync(branchFile, `${tree}\n`);
    assert.throws(() => readFile(mainCapability, request));
    fs.writeFileSync(branchFile, branchBytes);
    fs.writeFileSync(headFile, `${mainHead}\n`);
    assert.equal(readFile(mainCapability, request).head, mainHead);
    fs.writeFileSync(headFile, `${tree}\n`);
    assert.throws(
      () => readFile(mainCapability, request),
      /repository_file_worktree_mismatch/u,
    );
  } finally {
    fs.writeFileSync(headFile, headBytes);
    fs.writeFileSync(branchFile, branchBytes);
  }
  const nested = path.join(main, "nested-worktree");
  git(main, ["worktree", "add", "-b", "nested", nested, base]);
  const directFile = readFile(repositoryTarget(nested), request);
  const worktree = {
    relativePath: "nested-worktree",
    branch: "nested",
    expectedHead: base,
  };
  assert.deepEqual(
    readFile(mainCapability, { ...request, worktree }),
    directFile,
  );
  for (const wrongTarget of [
    { ...worktree, expectedHead: mainHead },
    { ...worktree, branch: "main" },
    { ...worktree, relativePath: "nonexistent-worktree" },
    { ...worktree, relativePath: "../linked" },
  ]) {
    assert.throws(() =>
      readFile(mainCapability, { ...request, worktree: wrongTarget }),
    );
  }
  const nestedMarker = path.join(nested, ".git");
  const savedNestedMarker = path.join(nested, "git-marker-before-target-read");
  fs.renameSync(nestedMarker, savedNestedMarker);
  try {
    fs.writeFileSync(nestedMarker, fs.readFileSync(linkedMarker), {
      flag: "wx",
    });
    assert.throws(
      () => readFile(mainCapability, { ...request, worktree }),
      /worktree_target_mismatch/u,
    );
  } finally {
    if (fs.existsSync(nestedMarker)) fs.unlinkSync(nestedMarker);
    fs.renameSync(savedNestedMarker, nestedMarker);
  }
  let advanced = false;
  const changedHead = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawn>) => {
      const result = Reflect.apply(spawn, childProcess, args);
      if (!advanced && Array.isArray(args[1]) && args[1].includes("diff")) {
        git(nested, ["update-ref", "refs/heads/nested", mainHead, base]);
        advanced = true;
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  try {
    assert.throws(
      () => readFile(mainCapability, { ...request, worktree }),
      /repository_file_worktree_mismatch/u,
    );
    assert.equal(advanced, true);
  } finally {
    changedHead.mock.restore();
    syncBuiltinESMExports();
    if (advanced)
      git(nested, ["update-ref", "refs/heads/nested", base, mainHead]);
  }
});

/** Root不成立ではGitを発行せず、正常な子Directoryは同じRootで読む。 */
test("DiscoveryはRoot拒否後に生Pathへfallbackしない", (t) => {
  const area = createRepositoryTestDirectory("discovery-boundary-");
  const fixture = area.path;
  fs.writeFileSync(path.join(fixture, ".git"), "gitdir: missing\n");
  const originalSpawn = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = originalSpawn;
    syncBuiltinESMExports();
    area.cleanup();
  });
  let calls = 0;
  childProcess.spawnSync = (() => {
    calls++;
    throw Error("rejected Root must not invoke Git");
  }) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  assert.equal(getRepositoryFromWorkingDirectory(fixture).status, "blocked");
  assert.equal(readRepositoryEntries(fixture).status, "unavailable");
  assert.equal(calls, 0);
  childProcess.spawnSync = originalSpawn;
  syncBuiltinESMExports();
  fs.unlinkSync(path.join(fixture, ".git"));
  git(fixture, ["init"]);
  fs.mkdirSync(path.join(fixture, "child"));
  fs.writeFileSync(path.join(fixture, "child", "inside.txt"), "inside\n");
  fs.writeFileSync(path.join(fixture, "outside.txt"), "outside\n");
  const observed = readRepositoryEntries(path.join(fixture, "child"));
  assert.equal(observed.status, "completed");
  assert.deepEqual(observed.trackedFilePaths, []);
  assert.deepEqual(
    observed.entries.map((entry) => entry.relativePath),
    ["inside.txt"],
  );
  git(fixture, ["add", "--", "child/inside.txt", "outside.txt"]);
  fs.writeFileSync(path.join(fixture, "child", "untracked.txt"), "");
  const withIndex = readRepositoryEntries(path.join(fixture, "child"));
  assert.equal(withIndex.status, "completed");
  assert.deepEqual(withIndex.trackedFilePaths, ["inside.txt"]);
  assert.deepEqual(
    withIndex.entries.map(({ relativePath }) => relativePath),
    ["inside.txt", "untracked.txt"],
  );
  if (process.platform !== "win32") {
    const relativePath = "literal\\separator.txt";
    fs.writeFileSync(path.join(fixture, "child", relativePath), "");
    git(fixture, ["add", "--", `child/${relativePath}`]);
    const observed = readRepositoryEntries(path.join(fixture, "child"));
    assert.equal(observed.status, "completed");
    assert.deepEqual(observed.trackedFilePaths, ["inside.txt", relativePath]);
  }
});

/**
 * Gitの一覧と削除済みFileの読取りは、無視・内部領域を含めずHEADとIndexを変えない。
 * @responsibility 実Gitの一覧・読取りとRepository状態の不変を照合する。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @precondition Repository-localの合成Gitと固定Base。
 * @stimulus 追跡・無視・削除・未追跡と内部領域を作り、一覧と削除済みFileを読む。
 * @observation 一覧の対象、削除済みFileの選択、HEADとIndex。
 * @oracle 無視・Git・内部領域を一覧に含めず、HEADとIndexを変えない。
 * @cleanup このCaseが作成したRepository-local Rootだけを回収する。
 * @boundary 実Git／Filesystem。Provider・Docker・認証は使用しない。Serverの公開経路での一覧・読取りはServerの試験が所有する。
 */
test("Gitの一覧と削除済みFileの読取りは無視・内部領域を含めずHEADとIndexを変えない", (t) => {
  const area = createRepositoryTestDirectory("verification-worktree-");
  const root = area.path;
  t.after(area.cleanup);
  const runGit = (args: string[]) => git(root, args);
  // 一覧は親Repository内のscopeも読めるが、操作Rootはexact検証を要求する。
  assert.equal(getRepository(root).status, "blocked");
  runGit(["init", "--initial-branch=main", "--template="]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\nignored/\n");
  fs.mkdirSync(path.join(root, "ignored"));
  fs.writeFileSync(path.join(root, "ignored", "tracked.txt"), "tracked\n");
  fs.writeFileSync(path.join(root, "ignored", "untracked.txt"), "private\n");
  fs.writeFileSync(path.join(root, "deleted.txt"), "deleted\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  runGit(["add", "source.txt", ".gitignore", "deleted.txt"]);
  runGit(["add", "-f", "ignored/tracked.txt"]);
  runGit([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "base",
  ]);
  const base = runGit(["rev-parse", "HEAD"]);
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
  fs.rmSync(path.join(root, "untracked.txt"));
  assert.equal(
    readRepositoryEntries(root).entries.some(
      (entry) => entry.relativePath === "untracked.txt",
    ),
    false,
  );
  assert.equal(runGit(["rev-parse", "HEAD"]), base);
  assert.deepEqual(fs.readFileSync(path.join(root, ".git", "index")), index);
  fs.unlinkSync(path.join(root, ".crdd", "state.json"));
  fs.rmdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
});

/** 合成Rootを公開取得入口で確認し、試験用の読取り対象を得る。 */
function repositoryTarget(root: string) {
  const result = getRepository(root);
  if (result.status !== "completed") throw Error("fixture_repository_invalid");
  return result.capability;
}

/**
 * 自己生成Git fixtureだけへ準備commandを発行する。
 * @responsibility 親Git環境・hook・署名・外部templateを準備Effectから除く。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @precondition rootは本試験内で作成したRepository-local Directory。
 * @stimulus 固定準備command。
 * @observation Gitの正常stdout。
 * @oracle 非zero・起動失敗は試験失敗。
 * @cleanup 呼出し元のafterでfixtureを回収する。
 * @boundary 合成RepositoryのGitのみ。
 */
function git(root: string, args: string[]) {
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      `core.hooksPath=${emptyConfig}`,
      "-c",
      "commit.gpgSign=false",
      ...args,
    ],
    {
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
        ),
        GIT_CONFIG_GLOBAL: emptyConfig,
        GIT_CONFIG_SYSTEM: emptyConfig,
      },
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
      maxBuffer: Infinity,
    },
  ).trim();
}

/**
 * 外部設定の発火対照と共通読取りの非発火を同じfixtureで確認する。
 * @responsibility 無害なmarkerだけを使い、抑止された処理と実読取り成功を分ける。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @precondition GitとNodeが利用可能。実Repository・資格を使わない。
 * @stimulus 外部diff／textconv／fsmonitor、親GIT_*、core.worktree、特殊Path。
 * @observation marker、元Treeの差分、index bytes、各読取り結果。
 * @oracle 対照はmarkerを作り、本番Adapterは作らず元indexを変更しない。
 * @cleanup 合成Repositoryとmarkerをafterで削除する。
 * @boundary ローカル実Gitのみ。外部送信・本体Git更新はない。
 */
test("Git読取りは外部処理・親対象注入を避けliteral Pathとindexを保つ", (t) => {
  const area = createRepositoryTestDirectory("git-read-");
  const root = area.path;
  t.after(area.cleanup);
  const work = path.join(root, "work");
  const other = path.join(root, "other");
  fs.mkdirSync(work);
  fs.mkdirSync(other);
  git(work, ["init", "--initial-branch=main", "--template="]);
  git(work, ["config", "user.name", "CRDD synthetic"]);
  git(work, ["config", "user.email", "synthetic@example.invalid"]);
  git(work, ["config", "core.autocrlf", "false"]);
  fs.writeFileSync(path.join(work, "file.txt"), "base\n");
  fs.writeFileSync(path.join(work, "[ab].txt"), "literal-base\n");
  fs.writeFileSync(path.join(work, "a.txt"), "other-base\n");
  git(work, ["add", "."]);
  git(work, ["commit", "-m", "synthetic base"]);
  const base = git(work, ["rev-parse", "HEAD"]);
  fs.writeFileSync(path.join(work, "file.txt"), "prepared\n");
  git(work, ["add", "file.txt"]);
  fs.writeFileSync(path.join(work, "file.txt"), "working\n");
  fs.writeFileSync(path.join(work, "[ab].txt"), "literal-working\n");
  fs.writeFileSync(path.join(work, "a.txt"), "other-working\n");
  fs.writeFileSync(path.join(work, "untracked.txt"), "untracked\n");
  const marker = path.join(root, "external-called");
  const probe = path.join(root, "external-probe.ts");
  fs.writeFileSync(
    probe,
    `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(marker)}, 'called'); process.stdout.write('converted\\n');`,
  );
  const command = `"${process.execPath.replaceAll("\\", "/")}" "${probe.replaceAll("\\", "/")}"`;
  git(work, ["config", "diff.external", command]);
  git(work, ["diff", "--ext-diff", "--no-textconv", "--", "file.txt"]);
  assert.equal(fs.readFileSync(marker, "utf8"), "called");
  fs.unlinkSync(marker);
  git(work, ["config", "--unset", "diff.external"]);
  fs.writeFileSync(
    path.join(work, ".gitattributes"),
    "file.txt diff=synthetic\n",
  );
  git(work, ["config", "diff.synthetic.textconv", command]);
  git(work, ["diff", "--textconv", "--", "file.txt"]);
  assert.equal(fs.readFileSync(marker, "utf8"), "called");
  fs.unlinkSync(marker);
  git(work, ["config", "core.fsmonitor", command]);
  git(work, ["status", "--porcelain"]);
  assert.equal(fs.readFileSync(marker, "utf8"), "called");
  fs.unlinkSync(marker);
  git(work, ["config", "diff.external", command]);
  const index = fs.readFileSync(path.join(work, ".git", "index"));
  const target = repositoryTarget(work);
  const changes = {
    preparedChanges: [],
    workingChanges: [],
    unregisteredPaths: [],
  };
  assert.ok(
    readTree(target, changes, "", undefined, 100).entries.some(
      (e) => e.path === "file.txt",
    ),
  );
  const patch = readWorkspaceStagingDiff(target, "file.txt");
  assert.match(patch.stagedPatch, /prepared/u);
  assert.match(patch.unstagedPatch, /working/u);
  const literal = readWorkspaceStagingDiff(target, "[ab].txt");
  assert.match(literal.unstagedPatch, /literal-working/u);
  assert.doesNotMatch(literal.unstagedPatch, /other-working/u);
  const changesObserved = readWorkingChanges(repositoryTarget(work), base);
  assert.ok(changesObserved.preparedChanges.includes("file.txt"));
  assert.ok(changesObserved.workingChanges.includes("file.txt"));
  assert.ok(changesObserved.unregisteredPaths.includes("untracked.txt"));
  assert.equal(fs.existsSync(marker), false);
  assert.deepEqual(fs.readFileSync(path.join(work, ".git", "index")), index);

  const linked = path.join(root, "linked");
  git(work, [
    "-c",
    "core.fsmonitor=false",
    "worktree",
    "add",
    "--detach",
    linked,
    base,
  ]);
  assert.equal(fs.lstatSync(path.join(linked, ".git")).isFile(), true);
  const linkedIndexPath = git(linked, ["rev-parse", "--git-path", "index"]);
  const linkedIndex = fs.readFileSync(path.resolve(linked, linkedIndexPath));
  const clean = readWorkingChanges(repositoryTarget(linked), base);
  assert.deepEqual(clean.workingChanges, []);
  assert.deepEqual(clean.preparedChanges, []);
  fs.writeFileSync(path.join(linked, "file.txt"), "linked-working\n");
  assert.match(
    readWorkspaceStagingDiff(repositoryTarget(linked), "file.txt")
      .unstagedPatch,
    /linked-working/u,
  );
  assert.equal(fs.existsSync(marker), false);

  assert.deepEqual(fs.readFileSync(path.join(work, ".git", "index")), index);
  assert.deepEqual(
    fs.readFileSync(path.resolve(linked, linkedIndexPath)),
    linkedIndex,
  );
  assert.equal(git(linked, ["rev-parse", "HEAD"]), base);

  const keys = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_CONFIG_COUNT",
    "GIT_CONFIG_KEY_0",
    "GIT_CONFIG_VALUE_0",
    "GIT_EXTERNAL_DIFF",
  ];
  const previous = keys.map((key) => process.env[key]);
  try {
    process.env.GIT_DIR = path.join(other, ".git");
    process.env.GIT_WORK_TREE = other;
    process.env.GIT_CONFIG_COUNT = "1";
    process.env.GIT_CONFIG_KEY_0 = "core.fsmonitor";
    process.env.GIT_CONFIG_VALUE_0 = command;
    process.env.GIT_EXTERNAL_DIFF = command;
    assert.match(
      readWorkspaceStagingDiff(target, "file.txt").unstagedPatch,
      /working/u,
    );
    git(work, ["config", "core.worktree", other]);
    assert.equal(getRepository(work).status, "blocked");
    assert.throws(
      () => readWorkspaceStagingDiff(target, "file.txt"),
      /verified_repository_root_required/u,
    );
    assert.equal(fs.existsSync(marker), false);
    assert.deepEqual(fs.readFileSync(path.join(work, ".git", "index")), index);
  } finally {
    keys.forEach((key, position) => {
      const value = previous[position];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
  git(work, ["config", "--unset", "core.worktree"]);
  git(work, ["config", "core.fsmonitor", "false"]);
  fs.writeFileSync(
    path.join(work, ".gitattributes"),
    "file.txt filter=synthetic\n",
  );
  git(work, ["config", "filter.synthetic.clean", command]);
  git(work, ["diff", "--no-ext-diff", "--no-textconv", "--", "file.txt"]);
  assert.equal(fs.readFileSync(marker, "utf8"), "called");
  fs.unlinkSync(marker);
  const filterIndex = fs.readFileSync(path.join(work, ".git", "index"));
  assert.throws(
    () => readFile(repositoryTarget(work), { path: "file.txt" }),
    /worktree_external_filter_unsupported/u,
  );
  assert.throws(
    () => readWorkspaceStagingDiff(target, "file.txt"),
    /repository_worktree_observation_failed/u,
  );
  assert.throws(
    () => readWorkingChanges(repositoryTarget(work), base),
    /local_change_set_observation_failed/u,
  );
  assert.equal(fs.existsSync(marker), false);
  assert.deepEqual(
    fs.readFileSync(path.join(work, ".git", "index")),
    filterIndex,
  );
  git(work, ["config", "--unset", "filter.synthetic.clean"]);
  git(work, ["config", "filter.synthetic.process", command]);
  assert.throws(() =>
    git(work, ["diff", "--no-ext-diff", "--no-textconv", "--", "file.txt"]),
  );
  assert.equal(fs.readFileSync(marker, "utf8"), "called");
  fs.unlinkSync(marker);
  assert.throws(
    () => readWorkspaceStagingDiff(target, "file.txt"),
    /repository_worktree_observation_failed/u,
  );
  assert.equal(fs.existsSync(marker), false);
  const failed = runGitReadCommand(other, ["ls-files", "-z"]);
  assert.notEqual(failed.status, 0);
  assert.throws(() => runGitReadCommand(work, ["commit"]), /unsupported/u);
  assert.equal(fs.existsSync(marker), false);
});

/**
 * 既存のProcess失敗分類と期限を維持する。
 * @responsibility 内部集約で固定容量上限を設けず、実行失敗を成功にしないことを確認する。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @precondition 実子Processは起動せずbuiltin差替えをCase終了時に解除する。
 * @stimulus 起動失敗・期限・出力超過と固定実行optionを観測する。
 * @observation 元error、二つの読取り操作の固定理由、上限、引数と環境。
 * @oracle 元失敗を保持し、独自の出力上限なし・30秒・shellなしを確認する。
 * @cleanup mock解除後にbuiltin exportを同期する。
 * @boundary 試験Process内の起動境界。実Gitの証明とは分ける。
 */
test("Git読取り集約は固定の出力上限を設けず起動失敗と期限を維持する", (t) => {
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  for (const code of ["ENOENT", "ETIMEDOUT", "ENOBUFS"]) {
    const error = Object.assign(new Error("synthetic"), { code });
    childProcess.spawnSync = ((
      _command: unknown,
      args: unknown,
      options: unknown,
    ) => {
      const argv = args as string[];
      const config = options as {
        shell: boolean;
        timeout: number;
        maxBuffer: number;
        env: Record<string, string>;
      };
      assert.ok(argv.includes("--no-optional-locks"));
      assert.ok(argv.includes("--literal-pathspecs"));
      assert.ok(argv.includes("core.fsmonitor=false"));
      assert.equal(config.shell, false);
      assert.ok(config.timeout > 0 && config.timeout <= 30_000);
      assert.equal(config.maxBuffer, Infinity);
      assert.equal(config.env.GIT_TERMINAL_PROMPT, "0");
      assert.equal(config.env.GIT_NO_LAZY_FETCH, "1");
      return {
        error,
        status: null,
        signal: null,
        stdout: Buffer.alloc(0),
        stderr: Buffer.alloc(0),
        output: [],
        pid: 0,
      };
    }) as unknown as typeof childProcess.spawnSync;
    syncBuiltinESMExports();
    assert.throws(
      () =>
        readTree(
          repositoryTarget(repository),
          { preparedChanges: [], workingChanges: [], unregisteredPaths: [] },
          "",
          undefined,
          50,
        ),
      /repository_worktree_observation_failed/u,
    );
    assert.throws(
      () => readWorkingChanges(repositoryTarget(repository), "HEAD"),
      /local_change_set_observation_failed:revision_changes/u,
    );
  }
});

/**
 * 外部filter設定の不存在と観測不能を区別する。
 * @responsibility 正規の設定なしだけをdiffへ接続し、拒否時の後続要求0を確認する。
 * @trace RFD-IT-005
 * @trace RFD-IT-008
 * @precondition 実子Processを起動しない。
 * @stimulus clean／process設定あり、設定読取り不正／異常、正規の設定なし。
 * @observation configとdiffの発行順・回数と元失敗。
 * @oracle exit1かつ空stdoutかつerrorなしだけが次のdiffへ進む。
 * @cleanup builtin差替えを解除する。
 * @boundary Process注入の局所確認。実Git対照とは区別する。
 */
test("外部filterの設定あり・観測不能ではdiffを発行しない", (t) => {
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  for (const variant of [
    "clean",
    "process",
    "unknown",
    "malformed",
    "absent",
  ]) {
    const calls: string[] = [];
    childProcess.spawnSync = ((_command: unknown, args: unknown) => {
      const argv = args as string[];
      const config = argv.includes("config");
      calls.push(config ? "config" : "diff");
      const stdout =
        config && variant !== "absent" && variant !== "unknown"
          ? Buffer.from(`filter.synthetic.${variant}\0`)
          : Buffer.alloc(0);
      return {
        status: config
          ? variant === "clean" || variant === "process"
            ? 0
            : variant === "unknown"
              ? 128
              : 1
          : 0,
        stdout,
        stderr: Buffer.alloc(0),
        signal: null,
        output: [],
        pid: 0,
      };
    }) as unknown as typeof childProcess.spawnSync;
    syncBuiltinESMExports();
    const result = runGitReadCommand(repository, [
      "diff",
      "--no-ext-diff",
      "--no-textconv",
    ]);
    assert.deepEqual(
      calls,
      variant === "absent" ? ["config", "diff"] : ["config"],
    );
    assert.equal(result.status, variant === "absent" ? 0 : null);
  }
});

/**
 * Stageの設定範囲と発行前停止を実Gitで確認する。
 * @responsibility ローカルclean／process・Global Filterを拒否し、Indexと選択内容を保つ。
 * @trace RFD-IT-014
 * @precondition 今回作成したRepository・Home・無害なFilterだけを使用する。
 * @stimulus Filterなし、実発火対照、設定あり、Global設定。
 * @observation Filter marker、Index bytes、add要求数、公開結果。
 * @oracle 拒否時はFilter未実行・Index不変・add要求0。設定なしでは選択内容をStageする。
 * @cleanup builtinと環境を復元し今回のFixtureを回収する。
 * @boundary ローカル実Git。実AI・Docker・外部Remoteなし。
 */
test("Stageは同じ設定範囲の外部FilterをEffect前に拒否する", (t) => {
  const area = createRepositoryTestDirectory("git-stage-filter-");
  const root = area.path;
  const work = path.join(root, "work");
  const home = path.join(root, "home");
  fs.mkdirSync(work);
  fs.mkdirSync(home);
  const environment = new Map(
    ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"].map((key) => [
      key,
      process.env[key],
    ]),
  );
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
    for (const [key, value] of environment) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    area.cleanup();
  });
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.XDG_CONFIG_HOME = home;
  git(work, ["init", "--initial-branch=main", "--template="]);
  git(work, ["config", "user.name", "CRDD synthetic"]);
  git(work, ["config", "user.email", "synthetic@example.invalid"]);
  git(work, ["config", "core.autocrlf", "false"]);
  fs.writeFileSync(path.join(work, ".gitattributes"), "*.txt filter=stage\n");
  fs.writeFileSync(path.join(work, "source.txt"), "base\n");
  git(work, ["add", "."]);
  git(work, ["commit", "-m", "base"]);
  fs.writeFileSync(path.join(work, "source.txt"), "selected\n");
  const marker = path.join(root, "filter-called");
  const probe = path.join(root, "filter.cjs");
  fs.writeFileSync(
    probe,
    `require("node:fs").writeFileSync(${JSON.stringify(marker)},"called");process.stdout.write("converted\\n");`,
  );
  const command = `"${process.execPath.replaceAll("\\", "/")}" "${probe.replaceAll("\\", "/")}"`;
  git(work, ["config", "filter.stage.clean", command]);
  git(work, ["add", "--", "source.txt"]);
  assert.equal(fs.existsSync(marker), true);
  assert.equal(git(work, ["show", ":source.txt"]), "converted");
  git(work, ["reset", "--quiet", "HEAD", "--", "source.txt"]);
  git(work, ["config", "--unset", "filter.stage.clean"]);
  fs.unlinkSync(marker);
  const capability = repositoryTarget(work);
  const before = fs.readFileSync(path.join(work, ".git", "index"));
  let addCalls = 0;
  childProcess.spawnSync = ((file, args, options) => {
    if ((args as readonly string[]).includes("add")) addCalls++;
    return Reflect.apply(original, childProcess, [file, args, options]);
  }) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  fs.mkdirSync(path.join(work, "sub"));
  fs.writeFileSync(path.join(work, "sub", "nested.txt"), "nested\n");
  for (const scope of [
    "clean",
    "process",
    "global",
    "unset",
    "unspecified",
    "directory",
    "mixed",
  ]) {
    const driver =
      scope === "unset" || scope === "unspecified" ? scope : "stage";
    fs.writeFileSync(
      path.join(work, ".gitattributes"),
      `*.txt filter=${driver}\n`,
    );
    const key =
      scope === "process" ? "filter.stage.process" : `filter.${driver}.clean`;
    if (scope === "global")
      fs.writeFileSync(
        path.join(home, ".gitconfig"),
        `[filter "stage"]\n clean = ${JSON.stringify(command)}\n`,
      );
    else git(work, ["config", key, command]);
    const rejected = stagePaths(
      capability,
      {
        paths:
          scope === "directory"
            ? ["sub"]
            : scope === "mixed"
              ? ["source.txt", ".gitattributes"]
              : ["source.txt"],
      },
      { authorize: () => true, containsSecret: () => false },
    );
    assert.equal(rejected.status, "blocked");
    assert.equal(rejected.reason, "prepare_external_filter_unavailable");
    assert.equal(rejected.effectIssued, false);
    assert.equal(fs.existsSync(marker), false);
    assert.deepEqual(fs.readFileSync(path.join(work, ".git", "index")), before);
    assert.equal(addCalls, 0);
    if (scope === "global") fs.unlinkSync(path.join(home, ".gitconfig"));
    else git(work, ["config", "--unset", key]);
  }
  fs.writeFileSync(path.join(work, ".gitattributes"), "*.txt filter=stage\n");
  git(work, ["config", "filter.lfs.clean", command]);
  const completed = stagePaths(
    capability,
    { paths: ["source.txt"] },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(completed.status, "completed");
  assert.equal(addCalls, 1);
  assert.equal(git(work, ["show", ":source.txt"]), "selected");
});

/**
 * Stage照会の異常・期限とSystem設定の継承を有限代役で確認する。
 * @responsibility 未設定と観測不能を分け、照会とaddで同じ設定範囲・合計期限を使う。
 * @trace RFD-IT-014
 * @stimulus 設定あり、非0、error、Signal、不正stdout、期限消費、正常。
 * @observation 要求順、渡した環境、期限、Effect field。
 * @oracle 正規exit1空出力だけがaddへ進み、失敗はEffect0。
 * @cleanup builtinと時計を復元する。実System設定は変更しない。
 * @boundary 子Process代役。実Gitの発火対照は別Case。
 */

test("Stageの観測不能と期限切れはaddを発行しない", (t) => {
  const original = childProcess.spawnSync;
  const descriptor = Object.getOwnPropertyDescriptor(performance, "now");
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
    if (descriptor) Object.defineProperty(performance, "now", descriptor);
    else Reflect.deleteProperty(performance, "now");
  });
  const capability = repositoryTarget(repository);
  for (const variant of [
    "configured",
    "failed",
    "error",
    "signal",
    "malformed",
    "expired",
    "absent",
    "not_applied",
    "attr_path",
    "attr_duplicate",
    "attr_missing",
    "attr_extra",
    "attr_utf8",
    "attr_failed",
    "attr_signal",
    "attr_expired",
    "files_failed",
  ]) {
    let now = 0;
    Object.defineProperty(performance, "now", {
      configurable: true,
      value: () => now,
    });
    const calls: string[] = [];
    childProcess.spawnSync = ((
      _file: unknown,
      args: unknown,
      options: unknown,
    ) => {
      const argv = args as readonly string[];
      // 子（gitlink）の扱いを決めるIndexの観測。gitlinkのないIndexとして返し、期限の進みに含めない。
      if (argv.includes("ls-files") && argv.includes("--stage"))
        return {
          status: 0,
          error: undefined,
          signal: null,
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          output: [],
          pid: 0,
        };
      const operation = argv.includes("config")
        ? "config"
        : argv.includes("ls-files")
          ? "files"
          : argv.includes("check-attr")
            ? "attributes"
            : "add";
      calls.push(operation);
      const opts = options as {
        env: Record<string, string>;
        timeout: number;
        maxBuffer: number;
        input?: Buffer;
      };
      assert.equal(opts.env.GIT_CONFIG_GLOBAL, undefined);
      assert.equal(opts.env.GIT_CONFIG_SYSTEM, undefined);
      assert.equal(opts.maxBuffer, Infinity);
      // ステージのFile一覧は、子の扱いを決めるため期限の開始直後にも読む（残り時間を渡す）。
      if (operation === "files")
        assert.ok([29_000, 30_000].includes(opts.timeout));
      else assert.equal(opts.timeout, operation === "config" ? 30_000 : 29_000);
      // 外部フィルターの確認より前に読むFile一覧（子の扱いの判定）では、経過時間を進めない。
      if (operation !== "files" || calls.includes("config"))
        now =
          variant === "expired" ||
          (variant === "attr_expired" && operation === "attributes")
            ? 30_001
            : 1000;
      let stdout = Buffer.alloc(0),
        status = 0;
      if (operation === "config") {
        status = ["failed", "error", "signal"].includes(variant)
          ? 128
          : ["absent", "malformed", "expired"].includes(variant)
            ? 1
            : 0;
        if (status === 0 || variant === "malformed")
          stdout = Buffer.from("filter.test.process\0");
      } else if (operation === "files") {
        status = variant === "files_failed" ? 128 : 0;
        stdout = Buffer.from("synthetic.txt\0");
      } else if (operation === "attributes") {
        assert.deepEqual(opts.input, Buffer.from("synthetic.txt\0"));
        stdout = Buffer.from(
          "synthetic.txt\0filter\0" +
            (variant === "not_applied" ? "unspecified" : "test") +
            "\0",
        );
        if (variant === "attr_path")
          stdout = Buffer.from("different.txt\0filter\0unspecified\0");
        if (variant === "attr_duplicate" || variant === "attr_extra")
          stdout = Buffer.concat([stdout, stdout]);
        if (variant === "attr_missing") stdout = Buffer.alloc(0);
        if (variant === "attr_utf8") stdout = Buffer.from([255, 0]);
        if (variant === "attr_failed") status = 128;
      }
      return {
        status,
        error: variant === "error" ? Error("synthetic") : undefined,
        signal:
          variant === "signal" ||
          (variant === "attr_signal" && operation === "attributes")
            ? "SIGTERM"
            : null,
        stdout,
        stderr: Buffer.alloc(0),
        output: [],
        pid: 0,
      };
    }) as unknown as typeof childProcess.spawnSync;
    syncBuiltinESMExports();
    const result = stagePaths(
      capability,
      { paths: ["synthetic.txt"] },
      { authorize: () => true, containsSecret: () => false },
    );
    const accepted = variant === "absent" || variant === "not_applied";
    assert.equal(
      calls.filter((value) => value === "add").length,
      accepted ? 1 : 0,
      variant,
    );
    assert.equal(result.effectIssued, accepted, variant);
    assert.equal(result.status, accepted ? "completed" : "blocked", variant);
  }
});
