/**
 * version-control:integration:repository-locationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility version-control:integration:repository-locationが所有する検証責務を実行する。
 * @trace RFD-IT-001
 * @trace RFD-IT-002
 * @level IT
 * @scope version-control、repository-root、git-layout、worktree、submodule
 * @boundary RFD-IT-001=Adjacent 1 Block: 開始Path→Version Control Adapter→Repository Manifest / RFD-IT-002=Related 2 Blocks: Path Observer→Version Control Adapter→Effect Gate
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  readRepositoryLocation,
  readRepositoryRevision,
} from "../../src/revision.ts";

import {
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
  getRepository,
  getRepositoryFromWorkingDirectory,
} from "../../src/location.ts";
import {
  inspectGitRepositoryLayout,
  inspectRepositoryGitObjectFormat,
} from "../../src/layout.ts";
import type { Repository } from "../../src/types.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const firstRevision = "1".repeat(40);
const secondRevision = "2".repeat(40);

/**
 * gitのTest準備責務を実行する。
 *
 * @responsibility gitがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus gitを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function git(cwd: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], {
    env: fixtureGitEnv(cwd, args),
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/**
 * repositoryのTest準備責務を実行する。
 *
 * @responsibility repositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus repositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function repository(t: test.TestContext): string {
  const area = createRepositoryTestDirectory("crdd-vc-root-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init"]);
  git(root, ["config", "user.name", "CRDD Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, "tracked.txt"), "baseline\n", "utf8");
  git(root, ["add", "tracked.txt"]);
  git(root, ["commit", "-m", "baseline"]);
  return fs.realpathSync.native(root);
}

/**
 * 未CommitのGitで実行Commit観測を捏造せず、受付と改訂照会の観測回数を限定する。
 * @responsibility 改訂APIがHEADを捏造せず、不正な入れ子境界とRoot失効を拒否することを確認する。
 * @trace RFD-IT-001
 * @precondition Repository内の自己生成試験領域とGitだけを使用する。
 * @stimulus 空Commitの前後、子Directoryからの受付と不正な入れ子境界、Git管理領域の退避後を観測する。
 * @observation 改訂値、HEADを開いた回数、受付拒否とRoot失効。
 * @oracle 未CommitではnullでCommit後だけ改訂を返す。受付と改訂照会は同じ観測を繰り返さず、不正な境界は拒否する。
 * @cleanup 自己生成Rootを実体確認後に削除し、不存在を確認する。
 * @boundary RFD-IT-001=Direct Boundary: 改訂観測→Git配置とFilesystem。
 */
test("未CommitのGitでは実行Revisionを捏造しない", (t) => {
  const area = createRepositoryTestDirectory("storage-identity-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init", "--quiet"]);
  assert.deepEqual(readRepositoryLocation(root), {
    directory: root,
    linked: false,
  });
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") throw new Error("fixture");
  assert.equal(readRepositoryRevision(getRepository(root).capability), null);
  git(root, [
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--allow-empty",
    "-m",
    "synthetic",
  ]);
  assert.ok(readRepositoryRevision(getRepository(root).capability));
  const nested = path.join(root, "nested");
  fs.mkdirSync(nested);
  assert.deepEqual(getRepository(nested), getRepository(null));
  const nonRepository = path.join(nested, "ordinary");
  fs.mkdirSync(nonRepository);
  assert.deepEqual(getRepository(nonRepository), getRepository(null));
  const alias = path.join(nonRepository, "alias");
  fs.symlinkSync(
    nested,
    alias,
    process.platform === "win32" ? "junction" : "dir",
  );
  try {
    assert.deepEqual(
      getRepositoryFromWorkingDirectory(alias),
      getRepository(null),
    );
  } finally {
    fs.unlinkSync(alias);
  }
  const head = path.join(root, ".git", "HEAD");
  const expectedRevision = git(root, ["rev-parse", "HEAD"]).trim();
  const open = fs.openSync;
  let headOpens = 0;
  const observed = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === head) headOpens += 1;
      return Reflect.apply(open, fs, args);
    },
  );
  try {
    assert.equal(
      resolveVerifiedRepositoryRootFromWorkingDirectory(nested),
      root,
    );
    const searchOpens = headOpens;
    assert.ok(searchOpens > 0);
    headOpens = 0;
    assert.equal(getRepositoryFromWorkingDirectory(nested).status, "completed");
    assert.equal(headOpens, searchOpens, "受付は探索済みの配置を読み直さない");
    headOpens = 0;
    assert.equal(resolveVerifiedRepositoryRoot(verified.capability), root);
    const layoutOpens = headOpens;
    headOpens = 0;
    const revision = readRepositoryRevision(verified.capability);
    assert.equal(revision?.revisionIdentity, expectedRevision);
    assert.ok(
      headOpens > 0 && headOpens <= layoutOpens + 1,
      "改訂照会は配置確認一回とHEADの安定読取りに留める",
    );
    headOpens = 0;
    const selected = readRepositoryRevision(verified.capability, {
      get revision() {
        assert.equal(headOpens, layoutOpens);
        return "HEAD";
      },
    });
    assert.equal(selected?.revisionIdentity, expectedRevision);
    assert.ok(headOpens >= layoutOpens * 2, "明示selectorの取得後は再観測する");
  } finally {
    observed.mock.restore();
  }
  fs.writeFileSync(path.join(nested, ".git"), "invalid git directory\n");
  assert.equal(readRepositoryLocation(nested), null);
  assert.deepEqual(
    getRepositoryFromWorkingDirectory(nested),
    getRepository(null),
  );
  fs.renameSync(path.join(root, ".git"), path.join(root, "retired-git"));
  assert.equal(readRepositoryLocation(root), null);
});

/**
 * exact and nested repository locations issue the same scoped capabilityを検証する。
 *
 * @responsibility exact and nested repository locations issue the same scoped capabilityの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus exact and nested repository locations issue the same scoped capabilityの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("exact and nested repository locations issue the same scoped capability", (t) => {
  const root = repository(t);
  const nested = path.join(root, "nested", "deeper");
  fs.mkdirSync(nested, { recursive: true });

  const exact = getRepository(root);
  const enclosing = getRepositoryFromWorkingDirectory(nested);
  assert.equal(exact.status, "completed");
  assert.equal(enclosing.status, "completed");
  assert.equal(resolveVerifiedRepositoryRoot(exact.capability), root);
  assert.equal(resolveVerifiedRepositoryRoot(enclosing.capability), root);
  assert.equal(resolveVerifiedRepositoryRootFromWorkingDirectory(nested), root);
});

/**
 * an invalid nested boundary is terminalを検証する。
 *
 * @responsibility an invalid nested boundary is terminalの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus an invalid nested boundary is terminalの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("an invalid nested boundary is terminal", (t) => {
  const root = repository(t);
  const nested = path.join(root, "nested");
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(nested, ".git"), "not a gitdir\n", "utf8");

  assert.deepEqual(getRepositoryFromWorkingDirectory(nested), {
    status: "blocked",
    reason: "repository_root_invalid",
    capability: null,
  });
  assert.throws(
    () => resolveVerifiedRepositoryRootFromWorkingDirectory(nested),
    (error: unknown) =>
      error instanceof Error &&
      error.message === "repository_boundary_invalid" &&
      !error.message.includes("git"),
  );
});

/**
 * a linked worktree is a valid exact repository rootを検証する。
 *
 * @responsibility a linked worktree is a valid exact repository rootの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus a linked worktree is a valid exact repository rootの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("a linked worktree is a valid exact repository root", (t) => {
  const root = repository(t);
  const area = createRepositoryTestDirectory("crdd-vc-linked-");
  const linked = path.join(area.path, "linked");
  t.after(area.cleanup);
  git(root, ["worktree", "add", "--detach", linked]);

  const result = getRepository(fs.realpathSync.native(linked));
  assert.equal(result.status, "completed");
});

/**
 * a standard submodule worktree is a distinct valid repository rootを検証する。
 *
 * @responsibility a standard submodule worktree is a distinct valid repository rootの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus a standard submodule worktree is a distinct valid repository rootの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("a standard submodule worktree is a distinct valid repository root", (t) => {
  const root = repository(t);
  const source = repository(t);
  git(root, [
    "-c",
    "protocol.file.allow=always",
    "submodule",
    "add",
    "--quiet",
    source,
    "dependency",
  ]);
  const dependency = fs.realpathSync.native(path.join(root, "dependency"));

  const result = getRepository(dependency);
  assert.equal(result.status, "completed");
  assert.equal(resolveVerifiedRepositoryRoot(result.capability), dependency);
});

/**
 * repository-local runtime writes do not invalidate repository identityを検証する。
 *
 * @responsibility repository-local runtime writes do not invalidate repository identityの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus repository-local runtime writes do not invalidate repository identityの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("repository-local runtime writes do not invalidate repository identity", (t) => {
  const root = repository(t);
  const result = getRepository(root);
  assert.equal(result.status, "completed");

  fs.mkdirSync(path.join(root, ".crdd"));
  assert.equal(resolveVerifiedRepositoryRoot(result.capability), root);
});

/**
 * a capability fails closed after its repository boundary disappearsを検証する。
 *
 * @responsibility a capability fails closed after its repository boundary disappearsの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus a capability fails closed after its repository boundary disappearsの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("a capability fails closed after its repository boundary disappears", (t) => {
  const root = repository(t);
  const result = getRepository(root);
  assert.equal(result.status, "completed");

  fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
  assert.equal(resolveVerifiedRepositoryRoot(result.capability), null);
});

/**
 * arbitrary directories and forged capability values fail closedを検証する。
 *
 * @responsibility arbitrary directories and forged capability values fail closedの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus arbitrary directories and forged capability values fail closedの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("arbitrary directories and forged capability values fail closed", (t) => {
  const area = createRepositoryTestDirectory("crdd-vc-none-");
  const arbitrary = area.path;
  t.after(area.cleanup);
  assert.equal(getRepository(arbitrary).status, "blocked");
  assert.equal(
    resolveVerifiedRepositoryRoot({
      contract: "crdd-version-control/repository-location",
    }),
    null,
  );
});

/**
 * Windows repository identity does not depend on caller path casingを検証する。
 *
 * @responsibility Windows repository identity does not depend on caller path casingの合否判定を所有する。
 * @trace RFD-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Windows repository identity does not depend on caller path casingの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-002=Direct Boundary: version-control Test Source→対象契約
 */
test("Windows Only: Windows repository identity does not depend on caller path casing", {
  skip: process.platform !== "win32",
}, (t) => {
  const root = repository(t);
  assert.equal(getRepository(root.toUpperCase()).status, "completed");
});

// 以下は旧coordinator:integration:repository-git-layoutから移管したGit配置観測の試験。
/**
 * temporaryRootのTest準備責務を実行する。
 *
 * @responsibility temporaryRootがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus temporaryRootを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function temporaryRoot(t: test.TestContext) {
  const area = createRepositoryTestDirectory("crdd-repository-layout-");
  t.after(area.cleanup);
  return area.path;
}

/**
 * makeGitDirectoryのTest準備責務を実行する。
 *
 * @responsibility makeGitDirectoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus makeGitDirectoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function makeGitDirectory(target: string) {
  fs.mkdirSync(path.join(target, "info"), { recursive: true });
  fs.writeFileSync(path.join(target, "HEAD"), "ref: refs/heads/main\n", "utf8");
  fs.writeFileSync(
    path.join(target, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
    "utf8",
  );
}

/**
 * Windowsの符号付きstat値から同じ64bit File IDを識別する。
 * @responsibility 上位bit付きIDの受理と別実体の拒否を実Readerで確認する。
 * @trace RFD-IT-001
 * @precondition 自己生成RepositoryとWindowsのstat表現を使用する。
 * @stimulus lstat／fstatに同じ負の64bit表現を返し、その後fstatだけ別IDへ変える。
 * @observation Layout候補の状態を観測する。
 * @oracle 同じIDは候補、別ID・ゼロ・範囲外は拒否する。
 * @cleanup mockを復元し自己生成Rootを回収する。
 * @boundary Version Control Reader→Filesystem。
 */
test("Windows Only: Windowsの上位bit付きFile IDは同一性を保ち欠測・差替えを拒否する", {
  skip: process.platform !== "win32",
}, (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  let invalid: bigint | null = null;
  let changed = false;
  const { lstatSync, fstatSync } = fs;
  /** 途中の失敗でも実体照合の前に両方の代役を外す。 @trace RFD-IT-001 */
  const checkIdentity = (forceFailure: boolean) => {
    try {
      for (const name of ["lstatSync", "fstatSync"] as const) {
        const original = fs[name];
        t.mock.method(fs, name, (...args: unknown[]) => {
          const metadata = Reflect.apply(original, fs, args) as
            | fs.BigIntStats
            | fs.Stats
            | undefined;
          if (metadata && typeof metadata.ino === "bigint") {
            metadata.ino =
              invalid ?? BigInt.asIntN(64, metadata.ino | (1n << 63n));
            if (changed && name === "fstatSync") metadata.ino ^= 1n;
          }
          return metadata;
        });
      }
      if (forceFailure) assert.fail("forced_stat_failure");
      assert.equal(
        inspectGitRepositoryLayout({ repositoryRoot }).status,
        "candidate",
      );
      changed = true;
      assert.equal(
        inspectGitRepositoryLayout({ repositoryRoot }).status,
        "blocked",
      );
      changed = false;
      for (const value of [0n, -(1n << 63n) - 1n]) {
        invalid = value;
        assert.equal(
          inspectGitRepositoryLayout({ repositoryRoot }).status,
          "blocked",
        );
      }
    } finally {
      // 後片付けは実際のFile IDで同一性を照合する。
      t.mock.restoreAll();
    }
  };
  assert.throws(() => checkIdentity(true), { message: "forced_stat_failure" });
  assert.equal(fs.lstatSync, lstatSync);
  assert.equal(fs.fstatSync, fstatSync);
  checkIdentity(false);
  assert.equal(fs.lstatSync, lstatSync);
  assert.equal(fs.fstatSync, fstatSync);
});

/**
 * 通常worktreeのcommon metadata候補をPath非保持で識別するを検証する。
 *
 * @responsibility 通常worktreeのcommon metadata候補をPath非保持で識別するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 通常worktreeのcommon metadata候補をPath非保持で識別するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("通常worktreeのcommon metadata候補をPath非保持で識別する", (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const result = inspectGitRepositoryLayout({ repositoryRoot });
  assert.equal(result.status, "candidate");
  assertPresent(result.layout);
  assert.equal(result.layout.kind, "normal_worktree");
  assert.equal(
    result.layout.excludeBackend,
    "common_git_directory_info_exclude",
  );
  assert.equal(JSON.stringify(result).includes(repositoryRoot), false);
});

/**
 * linked worktreeはcommondirを解決するを検証する。
 *
 * @responsibility linked worktreeはcommondirを解決するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus linked worktreeはcommondirを解決するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("linked worktreeはcommondirを解決する", (t) => {
  const parent = temporaryRoot(t);
  const repositoryRoot = path.join(parent, "linked");
  const commonGitDirectory = path.join(parent, "main.git");
  const gitDirectory = path.join(commonGitDirectory, "worktrees", "linked");
  fs.mkdirSync(repositoryRoot);
  makeGitDirectory(commonGitDirectory);
  fs.mkdirSync(gitDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(gitDirectory, "HEAD"),
    "ref: refs/heads/linked\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repositoryRoot, ".git"),
    `gitdir: ${gitDirectory}\n`,
    "utf8",
  );
  fs.writeFileSync(path.join(gitDirectory, "commondir"), "../..\n", "utf8");
  const result = inspectGitRepositoryLayout({ repositoryRoot });
  assert.equal(result.status, "candidate");
  assertPresent(result.layout);
  assert.equal(result.layout.kind, "linked_worktree");
});

/**
 * core.worktreeを使わない限定gitfile worktreeを候補化するを検証する。
 *
 * @responsibility core.worktreeを使わない限定gitfile worktreeを候補化するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus core.worktreeを使わない限定gitfile worktreeを候補化するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("core.worktreeを使わない限定gitfile worktreeを候補化する", (t) => {
  const parent = temporaryRoot(t);
  const repositoryRoot = path.join(parent, "dependency");
  const gitDirectory = path.join(parent, ".git", "modules", "dependency");
  fs.mkdirSync(repositoryRoot);
  makeGitDirectory(gitDirectory);
  fs.writeFileSync(
    path.join(repositoryRoot, ".git"),
    `gitdir: ${gitDirectory}\n`,
    "utf8",
  );
  const result = inspectGitRepositoryLayout({ repositoryRoot });
  assert.equal(result.status, "candidate");
  assertPresent(result.layout);
  assert.equal(result.layout.kind, "gitfile_worktree");
  assert.equal(result.layout.referencedRepositoriesModified, false);
});

/**
 * 標準submodule自身のcore.worktree構成をexact Rootとして受理するを検証する。
 *
 * @responsibility 標準submodule自身のcore.worktree構成をexact Rootとして受理するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 標準submodule自身のcore.worktree構成をexact Rootとして受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("標準submodule自身のcore.worktree構成をexact Rootとして受理する", (t) => {
  const parent = temporaryRoot(t);
  const repositoryRoot = path.join(parent, "dependency");
  const gitDirectory = path.join(parent, ".git", "modules", "dependency");
  fs.mkdirSync(repositoryRoot);
  makeGitDirectory(gitDirectory);
  fs.writeFileSync(
    path.join(gitDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = ../../../dependency\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repositoryRoot, ".git"),
    `gitdir: ${gitDirectory}\n`,
    "utf8",
  );
  const result = inspectGitRepositoryLayout({ repositoryRoot });
  assert.equal(result.status, "candidate");
  assertPresent(result.layout);
  assert.equal(result.layout.kind, "gitfile_worktree");
});

/**
 * 別Rootを指すcore.worktreeは全てのGit観測経路で拒否するを検証する。
 *
 * @responsibility 別Rootを指すcore.worktreeは全てのGit観測経路で拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 別Rootを指すcore.worktreeは全てのGit観測経路で拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("別Rootを指すcore.worktreeは全てのGit観測経路で拒否する", (t) => {
  const parent = temporaryRoot(t);
  const repositoryRoot = path.join(parent, "dependency");
  const otherRoot = path.join(parent, "other");
  const gitDirectory = path.join(parent, ".git", "modules", "dependency");
  fs.mkdirSync(repositoryRoot);
  fs.mkdirSync(otherRoot);
  makeGitDirectory(gitDirectory);
  fs.writeFileSync(
    path.join(gitDirectory, "config"),
    `[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = ${otherRoot.replaceAll("\\", "/")}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(repositoryRoot, ".git"),
    `gitdir: ${gitDirectory}\n`,
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).status,
    "blocked",
  );
  assert.equal(inspectRepositoryGitObjectFormat(repositoryRoot), null);
});

/**
 * bare Repositoryと不正gitfileを拒否するを検証する。
 *
 * @responsibility bare Repositoryと不正gitfileを拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus bare Repositoryと不正gitfileを拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("bare Repositoryと不正gitfileを拒否する", (t) => {
  const bare = temporaryRoot(t);
  fs.writeFileSync(path.join(bare, "HEAD"), "ref: refs/heads/main\n", "utf8");
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot: bare }).reason,
    "repository_worktree_required",
  );
  const invalid = path.join(bare, "worktree");
  fs.mkdirSync(invalid);
  fs.writeFileSync(path.join(invalid, ".git"), "not-a-gitdir\n", "utf8");
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot: invalid }).reason,
    "repository_git_file_invalid",
  );
});

/**
 * Git directoryのHEADまたは共通configが欠落する候補を拒否するを検証する。
 *
 * @responsibility Git directoryのHEADまたは共通configが欠落する候補を拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Git directoryのHEADまたは共通configが欠落する候補を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("Git directoryのHEADまたは共通configが欠落する候補を拒否する", (t) => {
  const repositoryRoot = temporaryRoot(t);
  fs.mkdirSync(path.join(repositoryRoot, ".git"));
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).status,
    "blocked",
  );
});

/**
 * 限定Repository formatだけをAuthority候補として受理するを検証する。
 *
 * @responsibility 限定Repository formatだけをAuthority候補として受理するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 限定Repository formatだけをAuthority候補として受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("限定Repository formatだけをAuthority候補として受理する", (t) => {
  const repositoryRoot = temporaryRoot(t);
  const gitDirectory = path.join(repositoryRoot, ".git");
  makeGitDirectory(gitDirectory);
  const config = path.join(gitDirectory, "config");
  fs.writeFileSync(config, "[core]\n\trepositoryformatversion = 0\n", "utf8");
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  for (const value of ["true", "", "yes", "on", "1", "no", "off", "0"]) {
    fs.writeFileSync(
      config,
      `[core]\n\trepositoryformatversion = 0\n\tbare = ${value}\n`,
      "utf8",
    );
    assert.equal(
      inspectGitRepositoryLayout({ repositoryRoot }).reason,
      "repository_git_config_unsupported",
    );
  }
  fs.writeFileSync(
    config,
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tbare = false\n",
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  fs.writeFileSync(
    config,
    "[core]\n\trepositoryformatversion = 1\n[extensions]\n\tworktreeConfig = true\n",
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  fs.writeFileSync(
    config,
    "[core]\n\trepositoryformatversion = 0\n\tworktree = ../other\n",
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  fs.writeFileSync(
    config,
    "[core]\n\trepositoryformatversion = 0\n[include]\n\tpath = ../shared\n",
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  fs.writeFileSync(
    config,
    '[core "not-the-core-section"]\n\trepositoryformatversion = 0\n',
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_config_unsupported",
  );
  fs.writeFileSync(
    config,
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tignorecase = true\n",
    "utf8",
  );
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).status,
    "candidate",
  );
});

/**
 * Git制御ファイルの観測は旧容量上限を理由に停止しない。
 *
 * @responsibility 旧容量上限の撤去をGit配置の観測で確認する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 旧上限以下と旧上限を超える制御ファイルを与える。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("control fileは旧容量上限を超えても読み取る", (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const head = path.join(repositoryRoot, ".git", "HEAD");
  fs.writeFileSync(head, "a".repeat(4096), "utf8");
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).status,
    "candidate",
  );
  fs.writeFileSync(head, "a".repeat(4097), "utf8");
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).status,
    "candidate",
  );
});

/**
 * lstat後にcontrol fileを同名の別実体へ置換しても読まないを検証する。
 *
 * @responsibility lstat後にcontrol fileを同名の別実体へ置換しても読まないの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus lstat後にcontrol fileを同名の別実体へ置換しても読まないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("lstat後にcontrol fileを同名の別実体へ置換しても読まない", (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const marker = path.join(repositoryRoot, ".git");
  const originalOpen = fs.openSync;
  let hasReplaced = false;
  fs.openSync = (target, ...args) => {
    if (!hasReplaced && target === path.join(marker, "HEAD")) {
      hasReplaced = true;
      fs.renameSync(target, `${target}.original`);
      fs.writeFileSync(target, "b".repeat(4097), "utf8");
    }
    return originalOpen.call(fs, target, ...args);
  };
  try {
    assert.equal(
      inspectGitRepositoryLayout({ repositoryRoot }).status,
      "blocked",
    );
  } finally {
    fs.openSync = originalOpen;
  }
});

/**
 * 同一handleの読取り中にsizeが変わる場合はblockedへ閉じるを検証する。
 *
 * @responsibility 同一handleの読取り中にsizeが変わる場合はblockedへ閉じるの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 同一handleの読取り中にsizeが変わる場合はblockedへ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("同一handleの読取り中にsizeが変わる場合はblockedへ閉じる", (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const originalRead = fs.readSync;
  let hasChanged = false;
  Reflect.set(fs, "readSync", (descriptor: number, ...args: unknown[]) => {
    if (!hasChanged) {
      hasChanged = true;
      fs.ftruncateSync(descriptor, 1);
    }
    return Reflect.apply(originalRead, fs, [descriptor, ...args]);
  });
  try {
    assert.equal(
      inspectGitRepositoryLayout({ repositoryRoot }).status,
      "blocked",
    );
  } finally {
    Reflect.set(fs, "readSync", originalRead);
  }
});

/**
 * realpath解決中にRepository directoryを別実体へ置換しても候補化しないを検証する。
 *
 * @responsibility realpath解決中にRepository directoryを別実体へ置換しても候補化しないの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus realpath解決中にRepository directoryを別実体へ置換しても候補化しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("realpath解決中にRepository directoryを別実体へ置換しても候補化しない", (t) => {
  const parent = temporaryRoot(t);
  const repositoryRoot = path.join(parent, "repository");
  fs.mkdirSync(repositoryRoot);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const originalNative = fs.realpathSync.native;
  let hasReplaced = false;
  Reflect.set(
    fs.realpathSync,
    "native",
    (target: unknown, ...args: unknown[]) => {
      if (!hasReplaced && target === repositoryRoot) {
        hasReplaced = true;
        fs.renameSync(repositoryRoot, `${repositoryRoot}.original`);
        fs.mkdirSync(repositoryRoot);
        makeGitDirectory(path.join(repositoryRoot, ".git"));
      }
      return Reflect.apply(originalNative, fs.realpathSync, [target, ...args]);
    },
  );
  try {
    assert.equal(
      inspectGitRepositoryLayout({ repositoryRoot }).status,
      "blocked",
    );
  } finally {
    Reflect.set(fs.realpathSync, "native", originalNative);
  }
});

/**
 * control fileのclose失敗を成功へ流用しないを検証する。
 *
 * @responsibility control fileのclose失敗を成功へ流用しないの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus control fileのclose失敗を成功へ流用しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("control fileのclose失敗を成功へ流用しない", (t) => {
  const repositoryRoot = temporaryRoot(t);
  makeGitDirectory(path.join(repositoryRoot, ".git"));
  const originalClose = fs.closeSync;
  let hasFailed = false;
  fs.closeSync = (descriptor) => {
    originalClose.call(fs, descriptor);
    if (!hasFailed) {
      hasFailed = true;
      throw new Error("fixture-close-failure");
    }
  };
  try {
    assert.equal(
      inspectGitRepositoryLayout({ repositoryRoot }).status,
      "blocked",
    );
  } finally {
    fs.closeSync = originalClose;
  }
});

/**
 * Git markerのlinkを拒否するを検証する。
 *
 * @responsibility Git markerのlinkを拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Git markerのlinkを拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("Git markerのlinkを拒否する", (t) => {
  const parent = temporaryRoot(t);
  const target = path.join(parent, "target.git");
  const repositoryRoot = path.join(parent, "repository");
  fs.mkdirSync(repositoryRoot);
  makeGitDirectory(target);
  try {
    fs.symlinkSync(
      target,
      path.join(repositoryRoot, ".git"),
      process.platform === "win32" ? "junction" : "dir",
    );
  } catch (error) {
    const code = errorCode(error);
    if (["EPERM", "EACCES", "ENOTSUP"].includes(code ?? "")) {
      t.skip(`link unavailable: ${code}`);
      return;
    }
    throw error;
  }
  assert.equal(
    inspectGitRepositoryLayout({ repositoryRoot }).reason,
    "repository_git_marker_link_rejected",
  );
});

/**
 * accessorとProxyを実行せずblockedへ閉じるを検証する。
 *
 * @responsibility accessorとProxyを実行せずblockedへ閉じるの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus accessorとProxyを実行せずblockedへ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("accessorとProxyを実行せずblockedへ閉じる", () => {
  let calls = 0;
  const accessor = {};
  Object.defineProperty(accessor, "repositoryRoot", {
    enumerable: true,
    get() {
      calls += 1;
      return path.resolve("fixture");
    },
  });
  assert.equal(inspectGitRepositoryLayout(accessor).status, "blocked");
  assert.equal(calls, 0);
  const target = { repositoryRoot: path.resolve("fixture") };
  const proxy = new Proxy(target, {
    ownKeys() {
      calls += 1;
      return ["repositoryRoot"];
    },
  });
  assert.equal(inspectGitRepositoryLayout(proxy).status, "blocked");
  assert.equal(calls, 0);
});

/**
 * 値の存在を型と実行時の両方で確認する。
 *
 * @responsibility 欠測値を試験失敗へ閉じる。
 * @trace RFD-IT-001
 * @precondition 判定対象の値を渡す。
 * @stimulus assertPresentを呼び出す。
 * @observation nullとundefinedを判定する。
 * @oracle どちらでもなければ非null型へ絞る。
 * @cleanup 作成資源はない。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function assertPresent<T>(value: T): asserts value is NonNullable<T> {
  assert.notEqual(value, null);
  assert.notEqual(value, undefined);
}

/**
 * 例外のcodeを文字列として取り出す。
 *
 * @responsibility Filesystem例外の分類値を試験へ渡す。
 * @trace RFD-IT-001
 * @precondition 捕捉した例外を渡す。
 * @stimulus errorCodeを呼び出す。
 * @observation codeプロパティを読む。
 * @oracle 文字列以外はundefinedを返す。
 * @cleanup 作成資源はない。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function errorCode(error: unknown): string | undefined {
  if (error === null || typeof error !== "object") return undefined;
  const code = Reflect.get(error, "code");
  return typeof code === "string" ? code : undefined;
}

// 以下は旧coordinator:integration:repository-root-resolutionから移管したRoot解決の試験。

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/**
 * repository root resolution binds a package working directory to the project rootを検証する。
 *
 * @responsibility repository root resolution binds a package working directory to the project rootの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus repository root resolution binds a package working directory to the project rootの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("repository root resolution binds a package working directory to the project root", () => {
  assert.equal(
    resolveVerifiedRepositoryRootFromWorkingDirectory(import.meta.dirname),
    fs.realpathSync.native(repositoryRoot),
  );
  assert.equal(
    resolveVerifiedRepositoryRootFromWorkingDirectory(repositoryRoot),
    fs.realpathSync.native(repositoryRoot),
  );
});

/**
 * repository root resolution does not walk past an invalid nested Git boundaryを検証する。
 *
 * @responsibility repository root resolution does not walk past an invalid nested Git boundaryの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus repository root resolution does not walk past an invalid nested Git boundaryの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("repository root resolution does not walk past an invalid nested Git boundary", (t) => {
  const area = createRepositoryTestDirectory("crdd-root-boundary-");
  t.after(area.cleanup);
  const outer = area.path;
  const nested = path.join(outer, "nested", "package");
  fs.mkdirSync(nested, { recursive: true });
  fs.writeFileSync(path.join(outer, ".git"), "invalid\n", "utf8");

  assert.throws(
    () => resolveVerifiedRepositoryRootFromWorkingDirectory(nested),
    /repository_boundary_invalid/u,
  );
});

/**
 * repository root resolution fails closed when no Git boundary existsを検証する。
 *
 * @responsibility repository root resolution fails closed when no Git boundary existsの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus repository root resolution fails closed when no Git boundary existsの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("repository root resolution fails closed when no Git boundary exists", () => {
  // A temporary directory inside this checkout inherits its Git boundary.
  // Inspect the volume root without creating files outside the repository.
  const target = path.parse(fs.realpathSync.native(repositoryRoot)).root;
  assert.equal(
    fs.existsSync(path.join(target, ".git")),
    false,
    "This integration case requires a volume root without a Git boundary",
  );
  assert.throws(
    () => resolveVerifiedRepositoryRootFromWorkingDirectory(target),
    /verified_repository_root_required/u,
  );
});

/**
 * repository root resolution contract exposes no pathを検証する。
 *
 * @responsibility repository root resolution contract exposes no pathの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus repository root resolution contract exposes no pathの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("repository root resolution contract exposes no path", () => {
  const observed = getRepository(repositoryRoot);
  assert.equal(observed.status, "completed");
  assert.ok(observed.capability);
  const contract = observed.capability;
  // 契約名の値はVersion Controlの試験が所有する。ここでは参照がPathを公開しないことだけを確認する。
  assert.deepEqual(Object.keys(contract), ["contract"]);
  assert.equal(JSON.stringify(contract).includes(repositoryRoot), false);
});

/**
 * 合成のGit管理Directoryを持つ一時Repositoryを作る。
 * @trace RFD-IT-001
 * @cleanup 登録済みhookが今回のRootだけを削除する。
 * @boundary Repository-local `.crdd-tmp/tests`の自己生成Rootだけ。
 */
function temporaryRepository(t: TestContext) {
  const area = createRepositoryTestDirectory("crdd-vc-ref-repository-");
  t.after(area.cleanup);
  const root = area.path;
  const git = path.join(root, ".git");
  fs.mkdirSync(path.join(git, "info"), { recursive: true });
  fs.mkdirSync(path.join(git, "refs", "heads"), { recursive: true });
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n", "utf8");
  fs.writeFileSync(
    path.join(git, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
    "utf8",
  );
  fs.writeFileSync(path.join(git, "info", "exclude"), "/.crdd/\n");
  fs.writeFileSync(
    path.join(git, "refs", "heads", "main"),
    `${firstRevision}\n`,
    "utf8",
  );
  return root;
}

/** 正常な元リポジトリで発行した参照を、改訂の負例にも使う。 @trace RFD-IT-001 */
function captureFixtureRevision(root: string) {
  const repo = getRepository(root);
  assert.equal(repo.status, "completed");
  assert.equal(
    readRepositoryRevision(repo.capability)?.revisionIdentity,
    firstRevision,
  );
  return repo.capability;
}

/**
 * linkedRepositoryのTest準備責務を実行する。
 *
 * @responsibility linkedRepositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus linkedRepositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
function linkedRepository(t: TestContext) {
  const area = createRepositoryTestDirectory("crdd-vc-linked-ref-repository-");
  t.after(area.cleanup);
  const parent = area.path;
  const root = path.join(parent, "linked");
  const commonGitDirectory = path.join(parent, "main.git");
  const git = path.join(commonGitDirectory, "worktrees", "linked");
  fs.mkdirSync(root);
  fs.mkdirSync(path.join(commonGitDirectory, "refs", "heads"), {
    recursive: true,
  });
  fs.mkdirSync(git, { recursive: true });
  fs.writeFileSync(path.join(root, ".git"), `gitdir: ${git}\n`, "utf8");
  fs.writeFileSync(path.join(git, "commondir"), "../..\n", "utf8");
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n", "utf8");
  fs.writeFileSync(
    path.join(commonGitDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(commonGitDirectory, "refs", "heads", "main"),
    `${firstRevision}\n`,
    "utf8",
  );
  return { root, commonGitDirectory };
}

/**
 * 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するを検証する。
 *
 * @responsibility 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否する", (t) => {
  const detached = temporaryRepository(t);
  const detachedRef = captureFixtureRevision(detached);
  fs.writeFileSync(
    path.join(detached, ".git", "HEAD"),
    `${"a".repeat(64)}\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(detachedRef), null);

  const loose = temporaryRepository(t);
  const looseRef = captureFixtureRevision(loose);
  fs.writeFileSync(
    path.join(loose, ".git", "refs", "heads", "main"),
    `${"b".repeat(64)}\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(looseRef), null);

  const packed = temporaryRepository(t);
  const packedRef = captureFixtureRevision(packed);
  fs.rmSync(path.join(packed, ".git", "refs", "heads", "main"));
  fs.writeFileSync(
    path.join(packed, ".git", "packed-refs"),
    `${"c".repeat(64)} refs/heads/main\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(packedRef), null);

  const sha256WithSha1Revision = temporaryRepository(t);
  const incompatibleRef = captureFixtureRevision(sha256WithSha1Revision);
  fs.writeFileSync(
    path.join(sha256WithSha1Revision, ".git", "HEAD"),
    `${firstRevision}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(sha256WithSha1Revision, ".git", "config"),
    "[core]\n\trepositoryformatversion = 1\n\tbare = false\n[extensions]\n\tobjectformat = sha256\n",
    "utf8",
  );
  assert.equal(readRepositoryRevision(incompatibleRef), null);
});

/** 改訂の拒否だけでなく、境界外の読み取りとpackedへの切替がないことを検証する。 @trace RFD-IT-001 */
function assertRefRejected(
  t: TestContext,
  repository: Repository,
  forbidden: readonly string[],
) {
  const watched = t.mock.method(fs, "openSync");
  try {
    assert.equal(readRepositoryRevision(repository), null);
    assert.equal(
      watched.mock.calls.some(({ arguments: [target] }) =>
        forbidden.includes(String(target)),
      ),
      false,
    );
  } finally {
    watched.mock.restore();
  }
}

/**
 * loose refの中間junctionと最終symlinkをRepository境界外として改訂観測で拒否する。
 *
 * @responsibility loose refの中間junctionと最終symlinkをRepository境界外としてpreflightで拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus loose refの中間junctionと最終symlinkをRepository境界外としてpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("loose refのリンクを読まずリンク先の欠測でもpackedへ進まない", (t) => {
  for (const linkedSegment of ["refs", "refs/heads"] as const) {
    const repository = temporaryRepository(t);
    const capability = captureFixtureRevision(repository);
    const externalArea = createRepositoryTestDirectory(
      "crdd-operation-external-ref-",
    );
    t.after(externalArea.cleanup);
    const external = externalArea.path;
    const link = path.join(repository, ".git", ...linkedSegment.split("/"));
    const ref = path.join(repository, ".git", "refs", "heads", "main");
    const packed = path.join(repository, ".git", "packed-refs");
    fs.writeFileSync(packed, `${secondRevision} refs/heads/main\n`);
    fs.rmSync(link, { recursive: true, force: true });
    const destination =
      linkedSegment === "refs"
        ? path.join(external, "refs")
        : path.join(external, "heads");
    fs.mkdirSync(
      linkedSegment === "refs" ? path.join(destination, "heads") : destination,
      { recursive: true },
    );
    const referent =
      linkedSegment === "refs"
        ? path.join(destination, "heads", "main")
        : path.join(destination, "main");
    fs.writeFileSync(referent, `${firstRevision}\n`, "utf8");
    fs.symlinkSync(
      destination,
      link,
      process.platform === "win32" ? "junction" : "dir",
    );
    assertRefRejected(t, capability, [ref, referent, packed]);
    fs.unlinkSync(referent);
    assertRefRejected(t, capability, [ref, referent, packed]);
  }

  const repository = temporaryRepository(t);
  const capability = captureFixtureRevision(repository);
  const externalFile = path.join(repository, "external-main");
  fs.writeFileSync(externalFile, `${firstRevision}\n`, "utf8");
  const ref = path.join(repository, ".git", "refs", "heads", "main");
  const packed = path.join(repository, ".git", "packed-refs");
  fs.writeFileSync(packed, `${secondRevision} refs/heads/main\n`);
  fs.rmSync(ref);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
  fs.symlinkSync(externalFile, ref, "file");
  assertRefRejected(t, capability, [ref, externalFile, packed]);
  fs.unlinkSync(externalFile);
  assertRefRejected(t, capability, [ref, externalFile, packed]);
  fs.unlinkSync(ref);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
  fs.renameSync(packed, externalFile);
  fs.symlinkSync(externalFile, packed, "file");
  assertRefRejected(t, capability, [externalFile, packed]);
});

/** 欠落観測中の親の置換を、正規の不存在へ誤変換しない。 @trace RFD-IT-001 */
test("loose refの欠落確認中に親が変わるとpackedへ進まない", (t) => {
  const root = temporaryRepository(t);
  const heads = path.join(root, ".git", "refs", "heads");
  const held = `${heads}-test-original`;
  const ref = path.join(heads, "topic", "main");
  const packed = path.join(root, ".git", "packed-refs");
  const empty = path.join(root, "empty-ref-fixture");
  fs.mkdirSync(path.join(heads, "topic"));
  fs.mkdirSync(path.join(empty, "topic"), { recursive: true });
  fs.writeFileSync(ref, `${firstRevision}\n`);
  fs.writeFileSync(
    path.join(root, ".git", "HEAD"),
    "ref: refs/heads/topic/main\n",
  );
  const capability = captureFixtureRevision(root);
  fs.unlinkSync(ref);
  fs.writeFileSync(packed, `${secondRevision} refs/heads/topic/main\n`);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );

  const original = fs.lstatSync;
  let renamed = false;
  let linked = false;
  const observed = t.mock.method(fs, "lstatSync", ((
    ...args: Parameters<typeof original>
  ) => {
    const info = Reflect.apply(original, fs, args);
    if (!renamed && args[0] === ref && args[1]?.throwIfNoEntry === false) {
      fs.renameSync(heads, held);
      renamed = true;
      fs.symlinkSync(
        empty,
        heads,
        process.platform === "win32" ? "junction" : "dir",
      );
      linked = true;
    }
    return info;
  }) as typeof original);
  try {
    assertRefRejected(t, capability, [
      ref,
      path.join(empty, "topic", "main"),
      packed,
    ]);
    assert.equal(linked, true, "欠落の走査中に親を置き換えた");
  } finally {
    observed.mock.restore();
    if (linked) fs.unlinkSync(heads);
    if (renamed) fs.renameSync(held, heads);
  }
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
});

/**
 * linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するを検証する。
 *
 * @responsibility linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するの合否判定を所有する。
 * @trace RFD-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-001=Direct Boundary: version-control Test Source→対象契約
 */
test("linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否する", (t) => {
  const repository = linkedRepository(t);
  const capability = captureFixtureRevision(repository.root);
  const externalArea = createRepositoryTestDirectory(
    "crdd-operation-linked-external-ref-",
  );
  t.after(externalArea.cleanup);
  const external = externalArea.path;
  fs.writeFileSync(path.join(external, "main"), `${firstRevision}\n`, "utf8");
  const heads = path.join(repository.commonGitDirectory, "refs", "heads");
  fs.rmSync(heads, { recursive: true, force: true });
  fs.symlinkSync(
    external,
    heads,
    process.platform === "win32" ? "junction" : "dir",
  );
  assertRefRejected(t, capability, [
    path.join(heads, "main"),
    path.join(external, "main"),
  ]);
});

/**
 * 相対Path・空文字・非文字列・NULを含むPathを既存理由で拒否する。
 * @trace RFD-IT-001
 * @stimulus 不正なPathと型を渡す。
 * @oracle すべてrepository_working_directory_invalidで拒否し、Filesystemを探さない。
 * @cleanup 読取りのみ。
 */
test("Repository Rootは直下の実体に解決し不正入力を拒否する", () => {
  for (const invalid of ["relative/path", "", 7, null, "C:\\path\u0000"])
    assert.throws(
      () => resolveVerifiedRepositoryRootFromWorkingDirectory(invalid),
      /^Error: repository_working_directory_invalid$/u,
    );
});
