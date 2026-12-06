/**
 * coordinator:integration:git-object-reader-integrationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:git-object-reader-integrationが所有する検証責務を実行する。
 * @trace RFD-IT-012
 * @level IT
 * @scope git、object、reader
 * @boundary RFD-IT-012=Direct Boundary: 検証済みRoot→Repository Observation Port→regular file／directory
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import {
  readCommitFile,
  readRepositorySnapshot,
} from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  inspectGitCommitTree,
  readGitCommitFile,
} from "../../../version-control/src/git/objects.ts";
import { resolveRepositoryGitLayout } from "../../../version-control/src/repository/layout.ts";
import { getRepository } from "../../../version-control/src/repository/location.ts";
import {
  bindWorkExternalSendPolicySource,
  borrowRepositorySource,
  verifyOwnedOperationManagementMountBinding,
} from "../../src/lifecycle/host.ts";
import { containsRecognizedSecretMaterial } from "../../src/lifecycle/validation.ts";
import {
  createGitPackedObjectFixture,
  mutateGitPackedObjectFixture,
} from "../fixtures/git-packed-object-fixture.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";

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
   * @boundary RFD-IT-012=Direct Boundary: coordinator Test Source→対象契約
   */
  test(`Git生成pack-only ${kind}はCommitとFileの読取りで完全bytesを復元する`, {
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
   * @boundary RFD-IT-012=Direct Boundary: coordinator Test Source→対象契約
   */
  test(`Git pack破損 ${mutation}はObject読取りで拒否する`, {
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
    assert.deepEqual(readGitCommitFile(request)?.bytes, fixture.selected.bytes);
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
 * @boundary RFD-IT-012=Direct Boundary: coordinator Test Source→対象契約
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

/** 同じ試行から固定Commitを読み、作業領域にもHostの作業用領域にも書き込まない。 @trace RFD-IT-012 */
test("分割試行は同じRepositoryの固定本文を読み作業領域を変更しない", async (t) => {
  const fixture = createRepositoryTestDirectory("object-current-");
  const root = fixture.path;
  const onExit: (() => void)[] = [];
  t.after(() => {
    for (const close of onExit.toReversed()) close();
    fixture.cleanup();
  });
  const git = path.join(root, ".git");
  fs.mkdirSync(path.join(git, "refs", "heads"), { recursive: true });
  fs.mkdirSync(path.join(git, "info"));
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(
    path.join(git, "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  fs.writeFileSync(path.join(git, "info", "exclude"), "/.crdd/\n");
  function writeObject(type: "blob" | "tree" | "commit", bytes: Buffer) {
    const data = Buffer.concat([
      Buffer.from(`${type} ${bytes.length}\0`),
      bytes,
    ]);
    const id = createHash("sha1").update(data).digest("hex");
    const directory = path.join(git, "objects", id.slice(0, 2));
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, id.slice(2)), deflateSync(data), {
      flag: "wx",
    });
    return id;
  }
  const expected = Buffer.from("# CRDD fixture\nCommit-only content.\n");
  const blob = writeObject("blob", expected);
  const tree = writeObject(
    "tree",
    Buffer.concat([
      Buffer.from("100644 README.md\0"),
      Buffer.from(blob, "hex"),
    ]),
  );
  const revision = writeObject(
    "commit",
    Buffer.from(`tree ${tree}\n\nreader fixture\n`),
  );
  const otherRevision = writeObject(
    "commit",
    Buffer.from(`tree ${tree}\nparent ${revision}\n\nreplacement\n`),
  );
  const branch = path.join(git, "refs", "heads", "main");
  fs.writeFileSync(branch, `${revision}\n`);
  const workingFile = path.join(root, "README.md");
  const working = Buffer.from("Uncommitted work remains untouched.\n");
  fs.writeFileSync(workingFile, working);

  const host = await startFixtureTaskHost(root, "git-reader", onExit);
  const { managementCapability, mountCapability } = host;
  const reference = bindWorkExternalSendPolicySource(managementCapability);
  assert.ok(reference);
  const binding = verifyOwnedOperationManagementMountBinding(
    managementCapability,
    mountCapability,
  );
  const source = borrowRepositorySource(
    reference,
    managementCapability,
    "external_send",
  );
  assert.deepEqual(source, {
    operationId: binding.operationId,
    repositoryRoot: root,
    revision,
  });
  assert.equal(
    borrowRepositorySource({}, managementCapability, "external_send"),
    null,
  );
  const before = fs.readdirSync(binding.mounts.workspace).sort();
  const workBefore = fs.readdirSync(root).sort();
  const read = readCommitFile(host.repository, {
    commit: source.revision,
    path: "README.md",
  });
  assert.ok(read);
  assert.equal(read.revisionIdentity, revision);
  assert.deepEqual(read.bytes, expected);
  assert.equal(
    containsRecognizedSecretMaterial("README.md", read.bytes),
    false,
  );
  assert.deepEqual(fs.readdirSync(binding.mounts.workspace).sort(), before);
  assert.deepEqual(fs.readdirSync(root).sort(), workBefore);
  assert.deepEqual(fs.readFileSync(workingFile), working);
  assert.equal(
    fs.existsSync(path.join(binding.mounts.workspace, ".git")),
    false,
  );
  assert.equal(
    fs.existsSync(path.join(binding.mounts.workspace, "README.md")),
    false,
  );
  try {
    fs.writeFileSync(branch, `${otherRevision}\n`);
    assert.equal(
      borrowRepositorySource(reference, managementCapability, "external_send"),
      null,
    );
  } finally {
    fs.writeFileSync(branch, `${revision}\n`);
  }
  host.finish();
});
