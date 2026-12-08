/**
 * 回復に渡すGit観測をアプリケーション層の試験で準備する。
 * @packageDocumentation
 * @responsibility 上位の確定済み保存先と既存の現在性判定だけを試験へ渡す。
 * @trace ERB-IT-014
 * @boundary 試験専用。製品の許可や保存は行わない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import type { TestContext } from "node:test";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import { types } from "node:util";
import * as versionControl from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";

/** 自己生成済みのDirectoryへ合成Gitだけを配置する。 @trace PRL-IT-012 */
export function writeRepositoryFixture(root: string) {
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
    `${"1".repeat(40)}\n`,
    "utf8",
  );
}

/** 自己生成した通常Directoryの実体を照合する。 @trace PRL-IT-012 */
function sameFixtureDirectory(
  current: fs.BigIntStats | undefined,
  expected: fs.BigIntStats | undefined,
) {
  return (
    current?.isDirectory() &&
    !current.isSymbolicLink() &&
    expected !== undefined &&
    current.dev === expected.dev &&
    current.ino === expected.ino &&
    current.birthtimeNs === expected.birthtimeNs
  );
}

/**
 * Windowsの一時的な移動拒否から、同じ自己生成Directoryの移動だけを再試行する。
 * @trace PRL-IT-012
 * @precondition この試験が所有する同じ親の通常Directoryと、未作成の退避先だけを渡す。
 * @failure 対象の変化、移動先の出現、EPERM以外、または再試行上限では試験を失敗させる。
 */
async function renameFixtureDirectory(from: string, to: string) {
  assert.equal(path.dirname(from), path.dirname(to));
  const original = fs.lstatSync(from, { bigint: true });
  assert.ok(original.isDirectory() && !original.isSymbolicLink());
  for (let attempt = 0; ; attempt++) {
    const current = fs.lstatSync(from, { bigint: true, throwIfNoEntry: false });
    assert.ok(
      sameFixtureDirectory(current, original),
      "fixture_rename_source_changed",
    );
    assert.equal(
      fs.lstatSync(to, { throwIfNoEntry: false }),
      undefined,
      "fixture_rename_destination_exists",
    );
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      if (
        process.platform !== "win32" ||
        (error as NodeJS.ErrnoException).code !== "EPERM" ||
        attempt === 5
      )
        throw error;
      await waitForWorkTimer(50 * (attempt + 1));
    }
  }
}

/**
 * 回復用の自己生成RepositoryでGitだけの変更と元Rootの置換を分けて起こす。
 * @trace PRL-IT-012
 * @boundary 同じ試験親の通常Directoryだけを移動し、実体が確認できる領域だけを回収する。
 */
export function createRecoveryRepositoryReplacementFixture(t: TestContext) {
  const directory = createRepositoryTestDirectory(
    "crdd-operation-replacement-",
  );
  const fixture = directory.path;
  const fixtureIdentity = fs.lstatSync(fixture, { bigint: true });
  const root = path.join(fixture, "repository");
  const original = path.join(fixture, "original");
  let initialIdentity: fs.BigIntStats | undefined;
  let replacementIdentity: fs.BigIntStats | undefined;
  t.after(() => {
    assert.ok(
      sameFixtureDirectory(
        fs.lstatSync(fixture, { bigint: true }),
        fixtureIdentity,
      ),
      "fixture_parent_changed",
    );
    for (const name of fs.readdirSync(fixture)) {
      const current = fs.lstatSync(path.join(fixture, name), { bigint: true });
      assert.ok(
        (name === "original" &&
          sameFixtureDirectory(current, initialIdentity)) ||
          (name === "repository" &&
            (sameFixtureDirectory(current, initialIdentity) ||
              sameFixtureDirectory(current, replacementIdentity))),
        "fixture_cleanup_unknown_directory",
      );
    }
    directory.cleanup();
  });
  fs.mkdirSync(root);
  initialIdentity = fs.lstatSync(root, { bigint: true });
  writeRepositoryFixture(root);
  return {
    root,
    changeHead() {
      fs.writeFileSync(
        path.join(root, ".git", "refs", "heads", "main"),
        `${"2".repeat(40)}\n`,
        "utf8",
      );
    },
    async replaceGitDirectory() {
      const git = path.join(root, ".git");
      const previousGit = path.join(root, ".git-previous-fixture");
      await renameFixtureDirectory(git, previousGit);
      fs.cpSync(previousGit, git, { recursive: true });
    },
    async replaceRoot() {
      let simulatedDenial = false;
      const rename = fs.renameSync;
      const watched = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (
            process.platform === "win32" &&
            args[0] === root &&
            args[1] === original &&
            !simulatedDenial
          ) {
            simulatedDenial = true;
            throw Object.assign(new Error("fixture_transient_rename_denial"), {
              code: "EPERM",
            });
          }
          return rename(...args);
        },
      );
      try {
        await renameFixtureDirectory(root, original);
      } finally {
        watched.mock.restore();
      }
      assert.equal(simulatedDenial, process.platform === "win32");
      assert.ok(
        sameFixtureDirectory(
          fs.lstatSync(original, { bigint: true }),
          initialIdentity,
        ),
      );
      fs.mkdirSync(root);
      replacementIdentity = fs.lstatSync(root, { bigint: true });
    },
  };
}

/**
 * 現行Hostの作業先となる試験専用Gitリポジトリを用意する。
 * @trace ERB-IT-003
 * @boundary 操作対象は既存fixtureが作成した試験Rootだけ。
 */
export function createHostNamespaceFixture(
  t: TestContext,
  cleanupAllowed: () => boolean = () => true,
) {
  const directory = createRepositoryTestDirectory("node-host-namespace-");
  t.after(() => {
    if (cleanupAllowed()) directory.cleanup();
  });
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", directory.path, ...args], { windowsHide: true });
  git("init", "--quiet");
  git(
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "--quiet",
    "-m",
    "fixture",
  );
  const verified = versionControl.getRepository(directory.path);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed")
    throw Error("fixture_repository_invalid");
  return {
    root: directory.path,
    parent: path.join(directory.path, ".crdd", "coordinator"),
    input: {
      root: verified.capability,
      purpose: "isolation_probe" as const,
      recordingCurrent: () => true,
    },
  };
}

/**
 * Host試験の共有Home親を今回の新品Rootへ限定する。
 * @responsibility 実ユーザーの設定・保持物に依存せず、同じ所在から排他を導出する。
 * @trace ERB-IT-014
 * @precondition rootは現在Caseが作成した専用Repositoryである。
 * @stimulus 所在取得元を自己所有Rootに設定し、既存の候補所在だけを作成する。
 * @observation 既存Home排他と回復準備の結果をCaseが検証する。
 * @oracle 実Homeの有無を試験前提にしない。
 * @cleanup 元設定を復元し、Caseの既存hookがRoot全体を回収する。
 * @boundary 試験Process内の設定と自己所有Filesystemのみ。
 */
export function useFixtureProviderHomeDirectory(
  t: TestContext,
  root: string,
  readCandidate: () => string | null,
) {
  const previous = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = root;
  t.after(() => {
    if (previous === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = previous;
  });
  const directory = readCandidate();
  assert.ok(directory);
  const relative = path.relative(root, directory);
  assert.ok(
    relative && !relative.startsWith("..") && !path.isAbsolute(relative),
  );
  fs.mkdirSync(directory, { recursive: true });
}

/**
 * 合成Repositoryに対する上位の回復受付を試験内で組み立てる。
 * @trace ERB-IT-014
 * @precondition Caseが生成したRepository参照、又は同じ参照に結合した保持設定だけを渡す。
 * @boundary Gitの観測は試験の準備。製品の回復Writerへは保存先と同期確認だけを渡す。
 */
export function prepareFixtureRecovery(input: unknown) {
  const value = (source: unknown, name: string): unknown => {
    if (!source || typeof source !== "object" || types.isProxy(source))
      return undefined;
    const field = Object.getOwnPropertyDescriptor(source, name);
    return field && "value" in field ? field.value : undefined;
  };
  const days = value(input, "historyRetentionDays");
  const capability = (
    days === undefined ? input : value(input, "root")
  ) as versionControl.Repository;
  const directory = versionControl.resolveVerifiedRepositoryRoot(capability);
  if (!directory) return null;
  const initial = versionControl.readRepositoryRevision(capability);
  if (!initial) return null;
  const retain = value(input, "revalidate");
  return {
    purpose: "recovery" as const,
    root: { directory },
    historyRetentionDays: typeof days === "number" ? days : null,
    revalidate(expected?: number) {
      const fresh = versionControl.readRepositoryRevision(capability);
      return (
        (expected === undefined ||
          (typeof retain === "function" && retain(expected) === true)) &&
        fresh !== null &&
        fresh.repositoryForm === initial.repositoryForm &&
        fresh.repositoryIdentity === initial.repositoryIdentity &&
        fresh.repositoryInstanceIdentity ===
          initial.repositoryInstanceIdentity &&
        fresh.revisionIdentity === initial.revisionIdentity
      );
    },
  };
}

/**
 * 所有領域作成の失敗を、試験だけの実Moduleとその分類器へ登録する。
 * @responsibility 本番のエラー記録を変更せず、Taskの所有領域の失敗分類を検証する。
 * @trace PRL-UT-014
 * @boundary 試験用URLの実Moduleだけを置換する。
 */
export async function loadOperationFailureFixture() {
  type OperationModule = typeof import("../../src/lifecycle/host.ts");
  type DirectoryFailure = NonNullable<
    ReturnType<
      OperationModule["classifyOwnedOperationDirectoryCreationFailure"]
    >
  >;
  const operationUrl = new URL(
    "../../src/lifecycle/host.ts?directory-failure-fixture",
    import.meta.url,
  );
  const hook = registerHooks({
    load(url, context, nextLoad) {
      if (url !== operationUrl.href) return nextLoad(url, context);
      return {
        shortCircuit: true,
        format: "module-typescript",
        source: `${fs.readFileSync(operationUrl, "utf8")}\nexport { throwOwnedOperationDirectoryCreationFailure };`,
      };
    },
  });
  try {
    const operation = (await import(operationUrl.href)) as OperationModule & {
      throwOwnedOperationDirectoryCreationFailure(
        cause: unknown,
        details: DirectoryFailure,
      ): never;
    };
    return { operation };
  } finally {
    hook.deregister();
  }
}
