/**
 * 固定Commitの公開読取りを実Gitで検証する。
 * @packageDocumentation
 * @responsibility 固定内容と現在の作業内容の分離、入力検査、作業領域に対する非変更を確認する。
 * @trace RCM-IT-003 RFD-IT-008
 * @level IT
 * @scope version-control、fixed-snapshot、fixed-file-read
 * @boundary 固定Commitの公開File読取り。外部AI・Dockerなし。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import {
  readCommitFile,
  getRepository,
  readRepositorySnapshot,
  type CommitFileReadRequest,
} from "../../src/index.ts";
import { resolveRepositoryGitLayout } from "../../src/layout.ts";
import { inspectGitCommitTree, readGitCommitFile } from "../../src/objects.ts";
import {
  createGitPackedObjectFixture,
  mutateGitPackedObjectFixture,
} from "../fixtures/git-packed-object-fixture.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/** 自己生成のRepositoryだけへ固定準備操作を発行する。 */
function git(root: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    env: fixtureGitEnv(root, args),
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}

/** Repository-localに作成し、同じRootだけを試験終了時に回収する。 */
function fixture(t: TestContext, first = "first\n") {
  const area = createRepositoryTestDirectory("vc-copy-case-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.mkdirSync(path.join(root, "docs"));
  fs.writeFileSync(path.join(root, "a.txt"), first);
  fs.writeFileSync(path.join(root, "docs", "fixed.txt"), "fixed\n");
  git(root, ["add", "--", "a.txt", "docs/fixed.txt"]);
  git(root, ["commit", "--quiet", "-m", "fixed"]);
  const commit = git(root, ["rev-parse", "HEAD"]);
  const target = getRepository(root);
  if (target.status !== "completed") throw Error("fixture_root_invalid");
  return { root, commit, repository: target.capability };
}

/** HEADや作業Fileの変更と、固定Commitの内容を混同しない。 */
test("固定CommitのFile読取りはHEAD・通常Indexを変更しない", (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, "docs", "fixed.txt"), "new-head\n");
  git(f.root, ["add", "--", "docs/fixed.txt"]);
  git(f.root, ["commit", "--quiet", "-m", "new-head"]);
  const head = git(f.root, ["rev-parse", "HEAD"]);
  fs.writeFileSync(path.join(f.root, "docs", "fixed.txt"), "working\n");
  const index = fs.readFileSync(path.join(f.root, ".git", "index"));
  const read = readCommitFile(f.repository, {
    commit: f.commit,
    path: "docs/fixed.txt",
  });
  assert.equal(read.status, "read");
  assert.equal(read.bytes.toString("utf8"), "fixed\n");
  assert.equal(read.mode, "100644");
  assert.equal(read.revisionIdentity, f.commit);
  assert.equal(
    readCommitFile(f.repository, {
      commit: f.commit,
      path: "docs/fixed.txt",
      extra: 3,
    } as CommitFileReadRequest).status,
    "unavailable",
  );
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), head);
  assert.deepEqual(fs.readFileSync(path.join(f.root, ".git", "index")), index);
});

/** 固定Treeで見つからないPathと、存在するが読めないObjectを混同しない。 @trace RFD-IT-008 */
test("固定Commitの不在と型不一致・Objectの破損を区別する", (t) => {
  const f = fixture(t);
  const read = (relativePath: string) =>
    readCommitFile(f.repository, { commit: f.commit, path: relativePath });
  fs.writeFileSync(path.join(f.root, "docs", "worktree-only.txt"), "new\n");
  assert.deepEqual(read("docs/worktree-only.txt"), { status: "missing" });
  assert.deepEqual(read("no-directory/no-file.txt"), { status: "missing" });
  assert.deepEqual(read("docs"), { status: "unavailable" });
  assert.deepEqual(read("a.txt/child.txt"), { status: "unavailable" });

  const commonDirectory = path.join(f.root, ".git");
  const blobId = writeObject(commonDirectory, "blob", Buffer.from("valid"));
  const tree = writeObject(
    commonDirectory,
    "tree",
    treeEntry("100644", "synthetic.txt", blobId),
  );
  const commit = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(`tree ${tree}\n\nsynthetic\n`),
  );
  const readSynthetic = () =>
    readCommitFile(f.repository, { commit, path: "synthetic.txt" });
  assert.equal(readSynthetic().status, "read");
  fs.writeFileSync(
    path.join(commonDirectory, "objects", blobId.slice(0, 2), blobId.slice(2)),
    deflateSync(Buffer.from("blob 5\0wrong")),
  );
  assert.deepEqual(readSynthetic(), { status: "unavailable" });
  assert.deepEqual(read("docs/worktree-only.txt"), { status: "missing" });
});

/** 原本・Commit・Path・未知fieldとAccessorを、Effect前に検査する。 */
test("固定File読取りは偽Root・不正入力・Accessorを拒否する", (t) => {
  const f = fixture(t);
  assert.equal(
    readCommitFile({ ...f.repository }, { commit: f.commit, path: "a.txt" })
      .status,
    "unavailable",
  );
  assert.equal(
    readCommitFile(f.repository, { commit: "f".repeat(40), path: "a.txt" })
      .status,
    "unavailable",
  );
  assert.equal(
    readCommitFile(f.repository, { commit: f.commit, path: "../a.txt" }).status,
    "unavailable",
  );
  assert.equal(
    readCommitFile(f.repository, {
      commit: f.commit,
      path: "a.txt",
      extra: Infinity,
    } as CommitFileReadRequest).status,
    "unavailable",
  );
  let wasInvoked = false;
  const accessor = Object.defineProperty({ path: "a.txt" }, "commit", {
    get() {
      wasInvoked = true;
      return f.commit;
    },
  });
  assert.equal(
    readCommitFile(f.repository, accessor as CommitFileReadRequest).status,
    "unavailable",
  );
  assert.equal(wasInvoked, false);
  const proxied = new Proxy(
    { commit: f.commit, path: "a.txt" },
    {
      ownKeys() {
        wasInvoked = true;
        return [];
      },
    },
  );
  assert.equal(readCommitFile(f.repository, proxied).status, "unavailable");
  assert.equal(wasInvoked, false);
});

// 以下は旧coordinator:integration:git-object-reader-contractから移管したGit Object読取りの試験。
/**
 * 固定Snapshotの旧容量上限撤去と構造検査の維持を検証する。
 * @responsibility 旧64KiB・64MiBを超える正常Blobと不正入力を対照化する。
 * @trace RFD-IT-012
 * @precondition Repository-localの所有fixtureだけを使用する。
 * @stimulus 旧上限の前後の固定Blobを容量指定なしで要求する。
 * @observation byte数・Hash・mode、返却拒否、getter不実行を観測する。
 * @oracle 正常Blobは全量を返し、廃止field・不正入力はnull。
 * @cleanup exact所有Rootを確認して回収する。
 * @boundary RFD-IT-012=Direct Boundary: Fixed Snapshot Port→Git object Reader
 */
test("固定Snapshotは旧64KiB・64MiBを超えるBlobを容量指定なしで読み取る", (t) => {
  const area = createRepositoryTestDirectory("git-read-object-");
  const root = area.path;
  const commonDirectory = path.join(root, ".git");
  fs.mkdirSync(path.join(commonDirectory, "objects"), { recursive: true });
  fs.mkdirSync(path.join(commonDirectory, "refs", "heads"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(commonDirectory, "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  fs.writeFileSync(
    path.join(commonDirectory, "HEAD"),
    "ref: refs/heads/fixture\n",
  );
  t.after(area.cleanup);
  const sizes = [65_536, 65_537, 64 * 1024 * 1024 + 1];
  const entries = sizes.map((size) => {
    const oid = writeObject(commonDirectory, "blob", Buffer.alloc(size, 0x61));
    return treeEntry("100644", `input-${size}.bin`, oid);
  });
  const tree = writeObject(commonDirectory, "tree", Buffer.concat(entries));
  const revision = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(
      `tree ${tree}\nauthor T <t@example.invalid> 0 +0000\ncommitter T <t@example.invalid> 0 +0000\n\nfixture\n`,
    ),
  );
  fs.writeFileSync(
    path.join(commonDirectory, "refs", "heads", "fixture"),
    `${revision}\n`,
  );
  const base = { commonDirectory, revision, relativePath: "input-65537.bin" };
  for (const size of sizes) {
    const read = readGitCommitFile({
      ...base,
      relativePath: `input-${size}.bin`,
    });
    assert.equal(read?.status, "read");
    assert.equal(read.bytes.length, size);
    assert.equal(read.mode, "100644");
    assert.equal(read.revision, revision);
    assert.equal(
      read.sha256,
      createHash("sha256").update(Buffer.alloc(size, 0x61)).digest("hex"),
    );
  }
  assert.equal(readGitCommitFile({ ...base, maximumBytes: 65_537 }), null);
  assert.equal(readGitCommitFile({ ...base, extra: true }), null);
  for (const key of [
    "commonDirectory",
    "revision",
    "relativePath",
    "maximumBytes",
  ] as const) {
    let getterCalls = 0;
    const accessor = Object.defineProperty({ ...base }, key, {
      get() {
        getterCalls += 1;
        return key === "maximumBytes" ? 65_537 : base[key];
      },
    });
    assert.equal(readGitCommitFile(accessor) === null, true, key);
    assert.equal(getterCalls, 0, key);
  }
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const read = readCommitFile(verified.capability, {
    commit: revision,
    path: base.relativePath,
  });
  assert.equal(read.status, "read");
  assert.equal(read.bytes.length, 65_537);
  assert.equal(
    readCommitFile(
      verified.capability,
      Object.assign(
        {
          commit: revision,
          path: base.relativePath,
        },
        { maximumBytes: Infinity },
      ),
    ).status,
    "unavailable",
  );
});

/**
 * temporaryFixtureのTest準備責務を実行する。
 *
 * @responsibility temporaryFixtureがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus temporaryFixtureを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
 */
function temporaryFixture(t: test.TestContext) {
  const area = createRepositoryTestDirectory("git-reader-");
  const root = area.path;
  t.after(area.cleanup);
  const commonDirectory = path.join(root, ".git");
  const workspace = path.join(root, "workspace");
  fs.mkdirSync(path.join(commonDirectory, "objects", "pack"), {
    recursive: true,
  });
  fs.mkdirSync(workspace);
  // Git子Processやホスト側Git設定に依存せず、製品に新規リポジトリの配置を検証させる。
  const tree = writeObject(commonDirectory, "tree", Buffer.alloc(0));
  const head = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(
      `tree ${tree}\nauthor Fixture <test@example.invalid> 0 +0000\ncommitter Fixture <test@example.invalid> 0 +0000\n\nfixture\n`,
    ),
  );
  fs.writeFileSync(path.join(commonDirectory, "HEAD"), `${head}\n`);
  fs.writeFileSync(
    path.join(commonDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
  );
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  return Object.freeze({
    commonDirectory,
    workspace,
    repository: repository.capability,
  });
}

/**
 * writeObjectのTest準備責務を実行する。
 *
 * @responsibility writeObjectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus writeObjectを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
 */
function writeObject(commonDirectory: string, type: string, bytes: Buffer) {
  const framed = Buffer.concat([
    Buffer.from(`${type} ${bytes.byteLength}\0`),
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
 * @trace RFD-IT-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus treeEntryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
 */
function treeEntry(mode: string, name: string, objectId: string) {
  return Buffer.concat([
    Buffer.from(`${mode} ${name}\0`),
    Buffer.from(objectId, "hex"),
  ]);
}

/**
 * 深いTreeと共有subtreeを旧深度quotaなしで読み取る。
 * @trace RFD-IT-012
 * @precondition Repository-localの自己生成Objectだけを使う。
 * @stimulus 70段Treeと別Pathから共有したsubtreeを読む。
 * @observation 完全Path・bytesと改ざんObjectの拒否を確認する。
 * @oracle 深い正常構造と共有subtreeは受理し、Hash不一致は拒否する。
 * @cleanup temporaryFixtureがexact所有Rootだけを回収する。
 * @boundary 固定GitObject→選択File読取り。
 */
test("Treeは70段と共有subtreeを受理し不正Hashを拒否する", (t) => {
  const f = temporaryFixture(t);
  const blob = writeObject(f.commonDirectory, "blob", Buffer.from("deep\n"));
  const shared = writeObject(
    f.commonDirectory,
    "tree",
    treeEntry("100644", "f.txt", blob),
  );
  let tree = shared;
  for (let index = 0; index < 70; index += 1)
    tree = writeObject(
      f.commonDirectory,
      "tree",
      treeEntry("40000", "d", tree),
    );
  const root = writeObject(
    f.commonDirectory,
    "tree",
    Buffer.concat([
      treeEntry("40000", "deep", tree),
      treeEntry("40000", "left", shared),
      treeEntry("40000", "right", shared),
    ]),
  );
  const revision = writeObject(
    f.commonDirectory,
    "commit",
    Buffer.from(`tree ${root}\n\nfixture\n`),
  );
  for (const relativePath of [
    `deep/${"d/".repeat(70)}f.txt`,
    "left/f.txt",
    "right/f.txt",
  ]) {
    const read = readGitCommitFile({
      commonDirectory: f.commonDirectory,
      revision,
      relativePath,
    });
    assert.equal(read?.status, "read");
    assert.equal(read.bytes.toString(), "deep\n");
  }
  const blobPath = path.join(
    f.commonDirectory,
    "objects",
    blob.slice(0, 2),
    blob.slice(2),
  );
  fs.writeFileSync(blobPath, deflateSync(Buffer.from("blob 5\0wrong")));
  assert.equal(
    readGitCommitFile({
      commonDirectory: f.commonDirectory,
      revision,
      relativePath: "right/f.txt",
    }),
    null,
  );
});

/**
 * Treeが自身を指すように差し替えられた場合、固定Commitの内容として採用しない。
 * @trace RFD-IT-012
 * @precondition 正常なTreeを持つリポジトリを試験領域に作る。
 * @stimulus 正常・不在の照会後、Treeの内容だけを自己参照へ差し替えて再度照会する。
 * @observation 公開結果のread、missing、unavailableを区別する。
 * @oracle 改ざんTreeを正常な内容や不在として返さず、別の正常なCommitは読める。
 * @cleanup この試験が作ったリポジトリだけを回収する。
 * @boundary 公開readCommitFile→Git Object。Hash照合後の私有循環ガードを直接観測する試験ではない。
 */
test("自己参照へ差し替えたTreeを不在と区別して拒否する", (t) => {
  const { commonDirectory, repository } = temporaryFixture(t);
  const original = Buffer.from("synthetic\n");
  const blob = writeObject(commonDirectory, "blob", original);
  const tree = writeObject(
    commonDirectory,
    "tree",
    treeEntry("100644", "leaf.txt", blob),
  );
  const commit = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(`tree ${tree}\n\nsynthetic\n`),
  );
  const intactTree = writeObject(
    commonDirectory,
    "tree",
    treeEntry("100644", "intact.txt", blob),
  );
  const intactCommit = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(`tree ${intactTree}\n\nintact\n`),
  );
  const read = (path: string) => readCommitFile(repository, { commit, path });
  const normal = read("leaf.txt");
  assert.equal(normal.status, "read");
  assert.deepEqual(normal.bytes, original);
  assert.deepEqual(read("self/leaf.txt"), { status: "missing" });

  const corruptTree = treeEntry("40000", "self", tree);
  fs.writeFileSync(
    path.join(commonDirectory, "objects", tree.slice(0, 2), tree.slice(2)),
    deflateSync(
      Buffer.concat([Buffer.from(`tree ${corruptTree.length}\0`), corruptTree]),
    ),
  );
  assert.deepEqual(read("self/leaf.txt"), { status: "unavailable" });
  const intact = readCommitFile(repository, {
    commit: intactCommit,
    path: "intact.txt",
  });
  assert.equal(intact.status, "read");
  assert.deepEqual(intact.bytes, original);
});

/**
 * 小さいPackだけで旧64段を越えるDeltaと形式不正を対照化する。
 * @trace RFD-IT-012
 * @precondition Repository-localに有効checksum付きの自己生成Packを置く。
 * @stimulus 70段のOFS／REF Deltaを読み、最後の参照を自己参照または途中で切れたOFS距離に変える。
 * @observation 完全bytes・Hashと不正参照の拒否を確認する。
 * @oracle 正常chainは受理し不正参照はunavailableを返す。
 * @cleanup この試験が作ったリポジトリだけを回収する。
 * @boundary 公開readCommitFile→Pack／Index→Git Object Reader。
 */
for (const kind of ["ofs", "ref"] as const) {
  test(`Packの70段${kind} Deltaは復元し不正参照を拒否する`, (t) => {
    const { commonDirectory, repository } = temporaryFixture(t);
    const header = Buffer.alloc(12);
    header.write("PACK");
    header.writeUInt32BE(2, 4);
    header.writeUInt32BE(71, 8);
    const entries: { id: Buffer; offset: number; bytes: Buffer }[] = [];
    let offset = 12;
    for (let index = 0; index <= 70; index += 1) {
      const body = Buffer.from(`value-${String(index).padStart(3, "0")}\n`);
      const id = createHash("sha1")
        .update(Buffer.from(`blob ${body.length}\0`))
        .update(body)
        .digest();
      const delta = Buffer.concat([
        Buffer.from([body.length, body.length, body.length]),
        body,
      ]);
      const payload = index === 0 ? body : delta;
      const code = index === 0 ? 3 : kind === "ofs" ? 6 : 7;
      const sizeHeader =
        payload.length < 16
          ? Buffer.from([(code << 4) | payload.length])
          : Buffer.from([
              (code << 4) | 0x80 | (payload.length & 15),
              payload.length >> 4,
            ]);
      const previous = entries[index - 1];
      const reference = !previous
        ? Buffer.alloc(0)
        : kind === "ref"
          ? previous.id
          : Buffer.from([offset - previous.offset]);
      assert.ok(!previous || kind === "ref" || offset - previous.offset < 128);
      const bytes = Buffer.concat([
        sizeHeader,
        reference,
        deflateSync(payload),
      ]);
      entries.push({ id, offset, bytes });
      offset += bytes.length;
    }
    const target = entries[70];
    const base = entries[0];
    assert.ok(target && base);
    const tree = writeObject(
      commonDirectory,
      "tree",
      Buffer.concat([
        treeEntry("100644", "base.txt", base.id.toString("hex")),
        treeEntry("100644", "deep.txt", target.id.toString("hex")),
      ]),
    );
    const revision = writeObject(
      commonDirectory,
      "commit",
      Buffer.from(`tree ${tree}\n\nfixture\n`),
    );
    // IndexとPackを同じchecksumへ結び付け、破損時にも外枠checksumは正しく保つ。
    const publish = () => {
      const content = Buffer.concat([
        header,
        ...entries.map((entry) => entry.bytes),
      ]);
      const checksum = createHash("sha1").update(content).digest();
      const pack = Buffer.concat([content, checksum]);
      const sorted = [...entries].sort((a, b) => Buffer.compare(a.id, b.id));
      const prefix = Buffer.alloc(8 + 256 * 4);
      prefix.writeUInt32BE(0xff744f63, 0);
      prefix.writeUInt32BE(2, 4);
      for (let byte = 0; byte < 256; byte += 1)
        prefix.writeUInt32BE(
          sorted.filter((entry) => (entry.id[0] ?? 0) <= byte).length,
          8 + byte * 4,
        );
      const crcs = Buffer.alloc(entries.length * 4);
      const offsets = Buffer.alloc(entries.length * 4);
      sorted.forEach((entry, index) => {
        crcs.writeUInt32BE(crc32(entry.bytes), index * 4);
        offsets.writeUInt32BE(entry.offset, index * 4);
      });
      const index = Buffer.concat([
        prefix,
        ...sorted.map((entry) => entry.id),
        crcs,
        offsets,
        checksum,
      ]);
      const name = `pack-${checksum.toString("hex")}`;
      const directory = path.join(commonDirectory, "objects", "pack");
      for (const old of fs.readdirSync(directory))
        fs.unlinkSync(path.join(directory, old));
      fs.writeFileSync(path.join(directory, `${name}.pack`), pack);
      fs.writeFileSync(
        path.join(directory, `${name}.idx`),
        Buffer.concat([index, createHash("sha1").update(index).digest()]),
      );
    };
    publish();
    const readFile = (path: string) =>
      readCommitFile(repository, { commit: revision, path });
    const assertBaseReadable = () => {
      const read = readFile("base.txt");
      assert.equal(read.status, "read");
      assert.equal(read.bytes.toString(), "value-000\n");
      assert.equal(read.blobId, base.id.toString("hex"));
    };
    const read = readFile("deep.txt");
    assert.equal(read.status, "read");
    assert.equal(read.bytes.toString(), "value-070\n");
    assert.equal(read.blobId, target.id.toString("hex"));
    const referenceOffset = (target.bytes[0] ?? 0) & 0x80 ? 2 : 1;
    if (kind === "ofs") target.bytes[referenceOffset] = 0;
    else target.id.copy(target.bytes, referenceOffset);
    publish();
    assertBaseReadable();
    assert.deepEqual(readFile("deep.txt"), { status: "unavailable" });
    if (kind === "ofs") {
      // Pack本体の末尾に、後続byteが必要な距離の最初のbyteだけを置く。
      target.bytes = Buffer.concat([
        target.bytes.subarray(0, referenceOffset),
        Buffer.from([0x80]),
      ]);
      publish();
      assertBaseReadable();
      assert.deepEqual(readFile("deep.txt"), { status: "unavailable" });
    }
  });
}

/**
 * Commit treeはheader先頭だけを採用し本文、欠落、重複と非Tree参照を拒否するを検証する。
 *
 * @responsibility Commit treeはheader先頭だけを採用し本文、欠落、重複と非Tree参照を拒否するの合否判定を所有する。
 * @trace RFD-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Commit treeはheader先頭だけを採用し本文、欠落、重複と非Tree参照を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
 */
test("Commit treeはheader先頭だけを採用し本文、欠落、重複と非Tree参照を拒否する", (t) => {
  const fixture = temporaryFixture(t);
  const treeId = writeObject(fixture.commonDirectory, "tree", Buffer.alloc(0));
  const otherTreeId = writeObject(
    fixture.commonDirectory,
    "tree",
    treeEntry(
      "100644",
      "fixture.txt",
      writeObject(fixture.commonDirectory, "blob", Buffer.from("fixture\n")),
    ),
  );
  const blobId = writeObject(
    fixture.commonDirectory,
    "blob",
    Buffer.from("not a tree\n"),
  );
  /**
   * inspectのTest準備責務を実行する。
   *
   * @responsibility inspectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
   * @trace RFD-IT-012
   * @precondition 呼出し元Test Caseが必要な入力を渡す。
   * @stimulus inspectを呼び出す。
   * @observation 返却値、生成fixtureまたは観測値を取得する。
   * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
   * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
   * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
   */
  const inspect = (commitBytes: string) =>
    inspectGitCommitTree({
      commonDirectory: fixture.commonDirectory,
      revision: writeObject(
        fixture.commonDirectory,
        "commit",
        Buffer.from(commitBytes),
      ),
    });

  assert.equal(
    inspect(
      `author A <a@example.test> 0 +0000\ncommitter A <a@example.test> 0 +0000\n\nmessage\ntree ${treeId}\n`,
    ),
    null,
  );
  assert.equal(
    inspect(`tree ${treeId}\nauthor A <a@example.test> 0 +0000`),
    null,
  );
  assert.equal(
    inspect(`tree ${treeId}\ntree ${otherTreeId}\n\nmessage\n`),
    null,
  );
  assert.equal(inspect(`tree ${blobId}\n\nmessage\n`), null);

  const valid = inspect(
    `tree ${treeId}\nauthor A <a@example.test> 0 +0000\ncommitter A <a@example.test> 0 +0000\n\nmessage\ntree ${otherTreeId}\n`,
  );
  assert.equal(valid?.status, "candidate");
  assert.equal(valid?.tree, treeId);
});

for (const kind of ["base", "ofs", "ref"] as const) {
  /**
   * Git生成pack-only ${kind}はCommitとFileの読取りで完全bytesを復元するを検証する。
   *
   * @responsibility Git生成pack-only ${kind}はCommitとFileの読取りで完全bytesを復元するの合否判定を所有する。
   * @trace RFD-IT-012
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus Git生成pack-only ${kind}はCommitとFileの読取りで完全bytesを復元するの対象操作を実行する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
   */
  test(`Windows Only: Git生成pack-only ${kind}はCommitとFileの読取りで完全bytesを復元する`, {
    skip: process.platform !== "win32",
  }, (t) => {
    const fixture = createGitPackedObjectFixture(kind);
    t.after(() => fixture.dispose());
    const { commonDirectory, revision, tree } = fixture;
    assert.deepEqual(inspectGitCommitTree({ commonDirectory, revision }), {
      status: "candidate",
      commit: revision,
      tree,
      externalGitCliUsed: false,
      repositoryPathReported: false,
    });
    for (const file of fixture.files) {
      const read = readGitCommitFile({
        commonDirectory,
        revision,
        relativePath: file.name,
      });
      assert.equal(read?.status, "read");
      assert.equal(read?.relativePath, file.name);
      assert.equal(read?.mode, file.mode);
      assert.deepEqual(read?.bytes, file.bytes);
      assert.equal(
        read?.sha256,
        createHash("sha256").update(file.bytes).digest("hex"),
      );
      assert.equal(
        createHash("sha1")
          .update(`blob ${file.bytes.length}\0`)
          .update(read?.bytes ?? Buffer.alloc(0))
          .digest("hex"),
        file.id,
      );
    }
  });
}

for (const mutation of [
  "index-checksum",
  "pack-checksum",
  "reference",
  "offset",
  "integer",
  "base-size",
  "copy",
  "result-size",
  "object-id",
] as const) {
  /**
   * Git pack破損 ${mutation}はObject読取りで拒否するを検証する。
   *
   * @responsibility Git pack破損 ${mutation}はObject読取りで拒否するの合否判定を所有する。
   * @trace RFD-IT-012
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus Git pack破損 ${mutation}はObject読取りで拒否するの対象操作を実行する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
   */
  test(`Windows Only: Git pack破損 ${mutation}はObject読取りで拒否する`, {
    skip: process.platform !== "win32",
  }, (t) => {
    const fixture = createGitPackedObjectFixture(
      mutation === "offset" ? "ofs" : "ref",
    );
    t.after(() => fixture.dispose());
    const { commonDirectory, revision } = fixture;
    const request = {
      commonDirectory,
      revision,
      relativePath: fixture.selected.name,
    };
    const read = readGitCommitFile(request);
    assert.equal(read?.status, "read");
    assert.deepEqual(read.bytes, fixture.selected.bytes);
    mutateGitPackedObjectFixture(fixture, mutation);
    const inspection = inspectGitCommitTree({
      commonDirectory,
      revision,
    });
    if (mutation === "index-checksum" || mutation === "pack-checksum") {
      assert.equal(inspection, null);
    } else {
      assert.equal(inspection?.status, "candidate");
      assert.equal(inspection?.tree, fixture.tree);
    }
    assert.equal(readGitCommitFile(request), null);
  });
}

/**
 * Repository-owned Git readerは外部Git CLIなしでCommitとTreeを照合するを検証する。
 *
 * @responsibility Repository-owned Git readerは外部Git CLIなしでCommitとTreeを照合するの合否判定を所有する。
 * @trace RFD-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository-owned Git readerは外部Git CLIなしでCommitとTreeを照合するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-012=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository-owned Git readerは外部Git CLIなしでCommitとTreeを照合する", () => {
  const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");
  const layout = resolveRepositoryGitLayout(repositoryRoot);
  const repository = readRepositorySnapshot(
    getRepository(repositoryRoot).capability,
  );
  assert.equal(repository?.status, "observed");
  assert.equal(repository?.repositoryPathReported, false);
  assert.equal(repository?.repositoryForm, "primary");
  const exact = inspectGitCommitTree({
    commonDirectory: layout.commonDirectory.realPath,
    revision: repository?.revisionIdentity,
  });
  assert.equal(exact?.status, "candidate");
  assert.equal(exact?.commit, repository?.revisionIdentity);
  assert.equal(exact?.tree, repository?.snapshotIdentity);
  assert.equal(exact?.externalGitCliUsed, false);
  assert.equal(exact?.repositoryPathReported, false);
});
