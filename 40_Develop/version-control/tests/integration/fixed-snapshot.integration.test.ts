/**
 * 固定Commitの公開読取りを実Gitで検証する。
 * @packageDocumentation
 * @responsibility 固定内容と現在の作業内容の分離、入力検査、作業領域に対する非変更を確認する。
 * @trace RCM-IT-003 RFD-IT-008
 * @level IT
 * @scope version-control、fixed-snapshot、fixed-file-read
 * @boundary 固定Commitの公開File読取り。外部AI・Dockerなし。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  readCommitFile,
  getRepository,
  type CommitFileReadRequest,
} from "../../src/index.ts";

const parent = path.resolve(
  import.meta.dirname,
  "../../../../.crdd/tests/vc-copy",
);

/** 自己生成のRepositoryだけへ固定準備操作を発行する。 */
function git(root: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}

/** Repository-localに作成し、同じRootだけを試験終了時に回収する。 */
function fixture(t: TestContext, first = "first\n") {
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, "case-"));
  t.after(() => {
    assert.equal(path.dirname(root), parent);
    assert.equal(fs.realpathSync.native(root), root);
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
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
  assert.equal(read?.bytes.toString("utf8"), "fixed\n");
  assert.equal(read?.mode, "100644");
  assert.equal(read?.revisionIdentity, f.commit);
  assert.equal(
    readCommitFile(f.repository, {
      commit: f.commit,
      path: "docs/fixed.txt",
      extra: 3,
    } as CommitFileReadRequest),
    null,
  );
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), head);
  assert.deepEqual(fs.readFileSync(path.join(f.root, ".git", "index")), index);
});

/** 原本・Commit・Path・未知fieldとAccessorを、Effect前に検査する。 */
test("固定File読取りは偽Root・不正入力・Accessorを拒否する", (t) => {
  const f = fixture(t);
  assert.equal(
    readCommitFile({ ...f.repository }, { commit: f.commit, path: "a.txt" }),
    null,
  );
  assert.equal(
    readCommitFile(f.repository, { commit: "f".repeat(40), path: "a.txt" }),
    null,
  );
  assert.equal(
    readCommitFile(f.repository, { commit: f.commit, path: "../a.txt" }),
    null,
  );
  assert.equal(
    readCommitFile(f.repository, {
      commit: f.commit,
      path: "a.txt",
      extra: Infinity,
    } as CommitFileReadRequest),
    null,
  );
  let wasInvoked = false;
  const accessor = Object.defineProperty({ path: "a.txt" }, "commit", {
    get() {
      wasInvoked = true;
      return f.commit;
    },
  });
  assert.equal(
    readCommitFile(f.repository, accessor as CommitFileReadRequest),
    null,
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
  assert.equal(readCommitFile(f.repository, proxied), null);
  assert.equal(wasInvoked, false);
});
