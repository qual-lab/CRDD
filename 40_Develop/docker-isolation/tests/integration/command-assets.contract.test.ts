/**
 * DIの固定ArtifactとDirectoryの実体観測を検証する。
 * @packageDocumentation
 * @responsibility Seccomp実物の照合とDirectory置換・Link・不存在を区別する。
 * @trace ERB-IT-004
 * @level IT
 * @boundary Artifact読取りと当該試験が作るRepository内Directoryだけ。実Docker・AI・過去保持物は操作しない。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { observeDockerDirectoryIdentity } from "../../src/docker-cli/config.ts";
import { resolveFixedExecutorSeccompProfile } from "../../src/execution/plan.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * 移管した固定Seccomp Resolverの実物と全拒否条件を確認する。
 * @responsibility 同じArtifactの読取り順と差替え拒否を保持する。
 * @trace ERB-IT-004
 * @precondition 正常は固定実物、異常は同じ本番関数と対象ファイルの観測代役を使う。
 * @stimulus file/link・容量・realpath・Hash・読取り例外・前後Identity差を一軸ずつ与える。
 * @observation 戻りPath/nullと読取り回数。
 * @oracle 全条件が一致する実物だけを返し、失敗はnullで書込み／Docker0。
 * @cleanup 固定実物は読取りだけ。代役を各条件の終了時に復元する。
 * @boundary DI固定Artifactと呼出し元の期待Identity。
 */
test("Seccomp Resolverは同じ固定実物を読みlinkと前後差を拒否する", async (t) => {
  const artifact = fileURLToPath(
    new URL("../../src/execution/provider-task-seccomp.json", import.meta.url),
  );
  const bytes = fs.readFileSync(artifact);
  const hash = createHash("sha256").update(bytes).digest("hex");
  assert.equal(
    resolveFixedExecutorSeccompProfile(hash, bytes.length),
    artifact,
  );
  for (const mode of [
    "normal",
    "file",
    "link",
    "bytes",
    "realpath",
    "read",
    "dev",
    "ino",
    "size",
    "mtimeNs",
    "hash",
  ])
    await t.test(mode, (t) => {
      const savedStat = fs.lstatSync(artifact, { bigint: true });
      const stats: unknown[][] = [];
      const paths: unknown[] = [];
      const reads: unknown[] = [];
      t.mock.method(fs, "lstatSync", (location: unknown, options: unknown) => {
        stats.push([location, options]);
        const changedField = ["dev", "ino", "size", "mtimeNs"].find(
          (field) => field === mode && stats.length === 2,
        );
        return {
          ...savedStat,
          isFile: () => mode !== "file",
          isSymbolicLink: () => mode === "link",
          ...(mode === "bytes" && { size: 0n }),
          ...(changedField && { [changedField]: -1n }),
        };
      });
      t.mock.method(fs.realpathSync, "native", (location: unknown) => {
        paths.push(location);
        return mode === "realpath" ? `${artifact}.different` : artifact;
      });
      t.mock.method(fs, "readFileSync", (location: unknown) => {
        reads.push(location);
        if (mode === "read") throw Error("fixture_read_failure");
        return mode === "hash" ? Buffer.from("wrong") : bytes;
      });
      assert.equal(
        resolveFixedExecutorSeccompProfile(hash, bytes.length),
        mode === "normal" ? artifact : null,
      );
      const beforePath = ["file", "link", "bytes"].includes(mode);
      const beforeRead = beforePath || mode === "realpath";
      assert.deepEqual(paths, beforePath ? [] : [artifact]);
      assert.deepEqual(reads, beforeRead ? [] : [artifact]);
      assert.deepEqual(
        stats,
        Array.from({ length: beforeRead || mode === "read" ? 1 : 2 }, () => [
          artifact,
          { bigint: true },
        ]),
      );
    });
});

/** 元実体の同Path差替えとjunctionを、Repository内の自己生成Directoryで反証する。 */
test("Directory実体観測は同Path差替え・不存在・junctionを区別する", (t) => {
  const repository = path.resolve(import.meta.dirname, "../../../..");
  assert.ok(fs.existsSync(path.join(repository, ".git")));
  // 試験領域は実体を確かめた`.crdd-tmp/tests`の直下にだけ作り、同じ実体だけを片付ける。
  const area = createRepositoryTestDirectory("di-fixed-paths-");
  const root = area.path;
  t.after(area.cleanup);
  const directory = path.join(root, "source");
  fs.mkdirSync(directory);
  const original = observeDockerDirectoryIdentity(directory);
  fs.renameSync(directory, path.join(root, "previous"));
  assert.throws(() => observeDockerDirectoryIdentity(directory));
  fs.mkdirSync(directory);
  assert.notEqual(observeDockerDirectoryIdentity(directory), original);
  const link = path.join(root, "link");
  fs.symlinkSync(
    directory,
    link,
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.throws(() => observeDockerDirectoryIdentity(link));
});
