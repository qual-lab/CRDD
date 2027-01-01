/**
 * Repository Worktree Tree／Diff公開契約を実Git境界で検証する。
 *
 * @packageDocumentation
 * @responsibility 遅延Tree、変更区分、Query拘束Cursor、選択File差分およびPath拒否の合否判定を所有する。
 * @trace RFD-IT-008
 * @level IT
 * @scope version-control、worktree-view
 * @boundary RFD-IT-008=Direct Boundary: Version Control Port→working tree・revision Observer→単一Snapshot
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { readWorkspaceStagingDiff } from "../../src/diff.ts";
import { readTree, validateRelativePath } from "../../src/files.ts";
import { getRepository } from "../../src/location.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * Test Repositoryへ固定Git Commandを実行する。
 *
 * @responsibility Worktree View試験のRepository前提を決定論的に構築する。
 * @trace RFD-IT-008
 * @precondition rootはTestが作成した一時Repositoryである。
 * @stimulus shellを使わずGit CLIへ固定引数を渡す。
 * @observation stdoutをUTF-8 Textとして返す。
 * @oracle Exit 0以外をTest失敗として扱う。
 * @cleanup 呼出し元Testのafter hookがRepositoryを削除する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
function git(root: string, gitArguments: readonly string[]): string {
  return execFileSync("git", ["-C", root, ...gitArguments], {
    env: fixtureGitEnv(root, gitArguments),
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}

/**
 * Repository TreeをDirectory単位で展開し選択FileのPrepared／Working差分を読むことを検証する。
 *
 * @responsibility TreeとDiffが同じ検証済みRepository境界と変更区分を保持することを確認する。
 * @trace RFD-IT-008
 * @precondition 追跡済みDirectory、Prepared変更、Working変更および未追跡Fileを持つRepositoryを構築する。
 * @stimulus Root／Directory Pageと二つの変更File差分を要求する。
 * @observation Entry順序、変更Flag、Cursor、Patchおよび未追跡状態を観測する。
 * @oracle Directoryを全再帰展開せず、Prepared／Workingを混同せず、別Directory Cursorと越境Pathを拒否する。
 * @cleanup Test Repositoryを再帰削除する。
 * @boundary RFD-IT-008=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository Treeを遅延展開し選択Fileの差分を区分して読む", (t) => {
  const area = createRepositoryTestDirectory("crdd-vc-tree-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init"]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.mkdirSync(path.join(root, "docs"));
  fs.writeFileSync(
    path.join(root, "docs", "prepared.md"),
    "baseline\n",
    "utf8",
  );
  fs.writeFileSync(path.join(root, "docs", "working.md"), "baseline\n", "utf8");
  fs.writeFileSync(path.join(root, "root.txt"), "root\n", "utf8");
  for (const name of ["a.txt", "B.txt", "é.txt", "あ.txt"])
    fs.writeFileSync(path.join(root, "docs", name), "page\n", "utf8");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "baseline"]);
  fs.writeFileSync(
    path.join(root, "docs", "prepared.md"),
    "prepared\n",
    "utf8",
  );
  git(root, ["add", "docs/prepared.md"]);
  fs.writeFileSync(path.join(root, "docs", "working.md"), "working\n", "utf8");
  fs.writeFileSync(path.join(root, "docs", "new.md"), "new\n", "utf8");

  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const changes = {
    preparedChanges: ["docs/prepared.md"],
    workingChanges: ["docs/working.md"],
    unregisteredPaths: ["docs/new.md"],
  } as const;
  const first = readTree(verified.capability, changes, "", undefined, 1);
  const longPath = `${"segment/".repeat(600)}file.txt`;
  assert.equal(validateRelativePath(longPath, false), longPath);
  assert.throws(() => validateRelativePath(`${longPath}/../outside`, false));
  const paddedCursor = Buffer.from(
    ` ${" ".repeat(8193)}${JSON.stringify(["", "docs"])}`,
    "utf8",
  ).toString("base64url");
  assert.ok(paddedCursor.length > 8192);
  const resumed = readTree(verified.capability, changes, "", paddedCursor, 1);
  assert.ok(resumed.entries.every((entry) => entry.path > "docs"));
  assert.throws(() =>
    readTree(verified.capability, changes, "docs", paddedCursor, 1),
  );
  assert.deepEqual(first.entries, [
    {
      path: "docs",
      name: "docs",
      kind: "directory",
      prepared: true,
      working: true,
      unregistered: true,
    },
  ]);
  assert.ok(first.nextCursor);
  const second = readTree(
    verified.capability,
    changes,
    "",
    first.nextCursor,
    1,
  );
  assert.equal(second.entries[0]?.path, "root.txt");
  const docs = readTree(verified.capability, changes, "docs", undefined, 50);
  const paged: string[] = [];
  let cursor: string | null = null;
  do {
    const page = readTree(verified.capability, changes, "docs", cursor, 1);
    paged.push(...page.entries.map((entry) => entry.path));
    assert.ok(paged.length <= docs.entries.length);
    cursor = page.nextCursor;
  } while (cursor !== null);
  assert.deepEqual(
    paged,
    docs.entries.map((entry) => entry.path),
  );
  assert.deepEqual(paged, [...new Set(paged)].sort());
  assert.deepEqual(
    docs.entries.map((entry) => [
      entry.path,
      entry.prepared,
      entry.working,
      entry.unregistered,
    ]),
    [
      ["docs/B.txt", false, false, false],
      ["docs/a.txt", false, false, false],
      ["docs/new.md", false, false, true],
      ["docs/prepared.md", true, false, false],
      ["docs/working.md", false, true, false],
      ["docs/é.txt", false, false, false],
      ["docs/あ.txt", false, false, false],
    ],
  );
  const prepared = readWorkspaceStagingDiff(
    verified.capability,
    "docs/prepared.md",
  );
  assert.match(prepared.stagedPatch, /\+prepared/u);
  assert.equal(prepared.unstagedPatch, "");
  const working = readWorkspaceStagingDiff(
    verified.capability,
    "docs/working.md",
  );
  assert.match(working.unstagedPatch, /\+working/u);
  assert.deepEqual(
    readWorkspaceStagingDiff(verified.capability, "docs/new.md"),
    {
      path: "docs/new.md",
      stagedPatch: "",
      unstagedPatch: "",
      untracked: true,
    },
  );
  assert.throws(
    () => readTree(verified.capability, changes, "docs", first.nextCursor, 10),
    /repository_worktree_cursor_invalid/u,
  );
  assert.throws(
    () => readWorkspaceStagingDiff(verified.capability, "../outside.txt"),
    /repository_worktree_path_invalid/u,
  );
  const linked = path.join(root, "linked");
  git(root, ["worktree", "add", "--detach", linked, "HEAD"]);
  for (const target of [root, linked]) {
    const observed = getRepository(target);
    assert.equal(observed.status, "completed");
    if (observed.status !== "completed")
      throw Error("fixture_repository_invalid");
    fs.unlinkSync(path.join(target, "root.txt"));
    const unstaged = readWorkspaceStagingDiff(observed.capability, "root.txt");
    assert.equal(unstaged.stagedPatch, "");
    assert.match(unstaged.unstagedPatch, /^-root\r?$/mu);
    git(target, ["add", "-u", "--", "root.txt"]);
    const staged = readWorkspaceStagingDiff(observed.capability, "root.txt");
    assert.equal(staged.unstagedPatch, "");
    assert.match(staged.stagedPatch, /^-root\r?$/mu);
    assert.equal(staged.untracked, false);
    assert.throws(
      () => readWorkspaceStagingDiff(observed.capability, "absent.txt"),
      /repository_file_not_found/u,
    );
  }
});
