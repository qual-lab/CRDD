/**
 * document-model:unit:repository-observationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility document-model:unit:repository-observationが所有する検証責務を実行する。
 * @trace PPR-UT-011
 * @level UT
 * @scope repository、filesystem、boundary、negative-control
 * @boundary PPR-UT-011=N/A: 実行記録Readerは外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createFilesystemRepositoryObservationPortFromRoot } from "../../../src/repository/filesystem-observer.ts";
import { createRepositoryTestDirectory } from "../../support/repository-test-directory.ts";

/**
 * 自己生成Rootの実Pathで観測操作を作る。
 * @trace PPR-UT-011
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
function portFor(root: string) {
  return createFilesystemRepositoryObservationPortFromRoot(
    fs.realpathSync.native(root),
  );
}

/**
 * Repository外PathをFilesystem観測前に拒否するを検証する。
 *
 * @responsibility Repository外PathをFilesystem観測前に拒否するの合否判定を所有する。
 * @trace PPR-UT-011
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 正規化されていない相対Path・絶対Pathを観測する。
 * @observation 結果とlstatの呼出しPathを観測する。
 * @oracle すべてinvalidで、Filesystemを観測しない。
 * @cleanup 自己生成Rootを清掃する。
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
test("Repository外PathをFilesystem観測前に拒否する", (t) => {
  const ownedRoot = createRepositoryTestDirectory("crdd-repository-root-");
  try {
    const port = portFor(ownedRoot.path);
    const lstat = t.mock.method(fs, "lstatSync");
    for (const unsafePath of [
      "",
      ".",
      "..",
      "../outside.txt",
      "folder//file.txt",
      "folder\\file.txt",
      "C:\\outside.txt",
      "/outside.txt",
      "\\\\server\\share\\outside.txt",
    ]) {
      assert.equal(port.observeFile(unsafePath).status, "invalid", unsafePath);
      assert.equal(
        port.observeDirectory(unsafePath).status,
        "invalid",
        unsafePath,
      );
    }
    assert.equal(lstat.mock.callCount(), 0);
  } finally {
    ownedRoot.cleanup();
  }
});

/**
 * 途中・末尾のリンクと種別違いをinvalidにし、Root外を読まないを検証する。
 *
 * @responsibility 区切りごとのlstatでリンク（junctionを含む）と種別違いを拒否する合否判定を所有する。
 * @trace PPR-UT-011
 * @precondition Root外を指すjunction（Windows）またはDirectoryのsymlinkを作る。
 * @stimulus リンク経由のFile、リンク自身のDirectory、種別の違う対象を観測する。
 * @observation 各結果の状態を観測する。
 * @oracle すべてinvalidで、Root外の内容を返さない。
 * @cleanup 自己生成Rootと外側Rootを清掃する。
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
test("途中・末尾のリンクと種別違いをinvalidにし、Root外を読まない", () => {
  const ownedRoot = createRepositoryTestDirectory("crdd-repository-root-");
  const ownedOutside = createRepositoryTestDirectory("crdd-outside-root-");
  try {
    const root = ownedRoot.path;
    fs.writeFileSync(path.join(ownedOutside.path, "outside.txt"), "outside");
    fs.mkdirSync(path.join(root, "folder"));
    fs.writeFileSync(path.join(root, "folder", "file.txt"), "inside");
    fs.symlinkSync(
      ownedOutside.path,
      path.join(root, "linked"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const port = portFor(root);
    assert.equal(port.observeFile("linked/outside.txt").status, "invalid");
    assert.equal(port.observeDirectory("linked").status, "invalid");
    assert.equal(port.observeFile("folder").status, "invalid");
    assert.equal(port.observeDirectory("folder/file.txt").status, "invalid");
    assert.equal(port.observeFile("folder/file.txt/x").status, "invalid");
    const resolved = port.observeFile("folder/file.txt");
    assert.equal(resolved.status, "resolved");
    if (resolved.status !== "resolved") return;
    assert.equal(resolved.source, "inside");
    assert.equal(
      resolved.targetPath,
      path.join(fs.realpathSync.native(root), "folder", "file.txt"),
    );
  } finally {
    ownedRoot.cleanup();
    ownedOutside.cleanup();
  }
});

/**
 * 観測できないPathを不存在や成功へ畳まないを検証する。
 *
 * @responsibility 欠測・観測失敗をunobservableとして返す合否判定を所有する。
 * @trace PPR-UT-011
 * @precondition 自己生成Rootを使う。
 * @stimulus 存在しないPathと、lstatが失敗するPathを観測する。
 * @observation 結果の状態を観測する。
 * @oracle unobservableを返し、例外を外へ出さない。
 * @cleanup 自己生成Rootを清掃する。
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
test("観測できないPathを不存在や成功へ畳まない", (t) => {
  const ownedRoot = createRepositoryTestDirectory("crdd-repository-root-");
  try {
    const port = portFor(ownedRoot.path);
    assert.equal(port.observeFile("missing.txt").status, "unobservable");
    assert.equal(port.observeDirectory("missing").status, "unobservable");
    t.mock.method(fs, "lstatSync", () => {
      throw new Error("observation failed");
    });
    assert.equal(port.observeDirectory("40_Develop").status, "unobservable");
  } finally {
    t.mock.restoreAll();
    ownedRoot.cleanup();
  }
});

/**
 * Directory列挙は名前順とEntry種別を固定しlinkを通常Directoryへ畳まないを検証する。
 *
 * @responsibility Directory列挙は名前順とEntry種別を固定しlinkを通常Directoryへ畳まないの合否判定を所有する。
 * @trace PPR-UT-011
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Directory列挙は名前順とEntry種別を固定しlinkを通常Directoryへ畳まないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
test("Directory列挙は名前順とEntry種別を固定しlinkを通常Directoryへ畳まない", () => {
  const ownedRoot = createRepositoryTestDirectory("crdd-repository-root-");
  const root = ownedRoot.path;
  const ownedOutside = createRepositoryTestDirectory("crdd-outside-root-");
  const outside = ownedOutside.path;
  try {
    fs.mkdirSync(path.join(root, "entries"));
    fs.mkdirSync(path.join(root, "entries", "b-directory"));
    fs.writeFileSync(path.join(root, "entries", "a-file.txt"), "a", "utf8");
    fs.symlinkSync(
      outside,
      path.join(root, "entries", "c-link"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const observed = portFor(root).observeDirectory("entries");
    assert.equal(observed.status, "resolved");
    if (observed.status !== "resolved") return;
    assert.deepEqual(observed.entries, [
      { name: "a-file.txt", kind: "file" },
      { name: "b-directory", kind: "directory" },
      { name: "c-link", kind: "symbolic-link" },
    ]);
  } finally {
    ownedRoot.cleanup();
    ownedOutside.cleanup();
  }
});

/**
 * lstatの後に別のFileへ差し替えられたら読まずにcloseするを検証する。
 *
 * @responsibility 開いたFileとlstatしたFileの実体が違えば読まない合否判定を所有する。
 * @trace PPR-UT-011
 * @precondition Root内とRoot外に通常Fileを作る。
 * @stimulus openを差し替え、Root外のFileを開かせる。
 * @observation 結果、読取り回数、close回数を観測する。
 * @oracle invalidで、読まずに一回closeする。
 * @cleanup 自己生成Rootと外側Rootを清掃する。
 * @boundary PPR-UT-011=Direct Boundary: document-model Test Source→対象契約
 */
test("lstatの後に別のFileへ差し替えられたら読まずにcloseする", (t) => {
  const ownedRoot = createRepositoryTestDirectory("crdd-repository-root-");
  const ownedOutside = createRepositoryTestDirectory("crdd-outside-root-");
  try {
    fs.writeFileSync(path.join(ownedRoot.path, "inside.txt"), "inside");
    const outsidePath = path.join(ownedOutside.path, "outside.txt");
    fs.writeFileSync(outsidePath, "outside");
    const port = portFor(ownedRoot.path);
    const open = fs.openSync;
    t.mock.method(fs, "openSync", (_target: fs.PathLike, flags: number) =>
      open(outsidePath, flags),
    );
    const read = t.mock.method(fs, "readFileSync");
    const close = t.mock.method(fs, "closeSync");
    assert.equal(port.observeFile("inside.txt").status, "invalid");
    assert.equal(read.mock.callCount(), 0);
    assert.equal(close.mock.callCount(), 1);
  } finally {
    t.mock.restoreAll();
    ownedRoot.cleanup();
    ownedOutside.cleanup();
  }
});
