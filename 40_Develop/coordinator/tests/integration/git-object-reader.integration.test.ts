/**
 * 分割試行が借用する固定改訂と作業領域の分離を検証する。
 *
 * @packageDocumentation
 * @responsibility 分割試行の送信元参照が同じRepositoryの固定改訂へ結び付き、作業領域とHostの作業用領域を変更しないことを確認する。
 * @trace RFD-IT-012
 * @level IT
 * @scope git、object、reader
 * @boundary RFD-IT-012=Direct Boundary: 検証済みRoot→Repository Observation Port→regular file／directory。Git Object Reader自体の試験はversion-controlが所有する。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { containsRecognizedSecretMaterial } from "@qual-lab/crdd-execution-model";
import {
  bindWorkRepositorySource,
  borrowRepositorySource,
  verifyOwnedOperationManagementMountBinding,
} from "../../src/lifecycle/host.ts";
import { readTestCommittedFile } from "../support/git-repository.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";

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
  const reference = bindWorkRepositorySource(managementCapability);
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
  const before = fs.readdirSync(binding.mounts.tmp).sort();
  const workBefore = fs.readdirSync(root).sort();
  // 固定Commitの読取り自体はversion-controlの試験が所有する。ここでは同じ改訂を試験用のGit CLIで読む。
  const read = readTestCommittedFile(root, source.revision, "README.md");
  assert.ok(read);
  assert.deepEqual(Buffer.from(read.bytes), expected);
  assert.equal(
    containsRecognizedSecretMaterial("README.md", read.bytes),
    false,
  );
  assert.deepEqual(fs.readdirSync(binding.mounts.tmp).sort(), before);
  assert.deepEqual(fs.readdirSync(root).sort(), workBefore);
  assert.deepEqual(fs.readFileSync(workingFile), working);
  assert.equal(fs.existsSync(path.join(binding.mounts.tmp, ".git")), false);
  assert.equal(
    fs.existsSync(path.join(binding.mounts.tmp, "README.md")),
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
