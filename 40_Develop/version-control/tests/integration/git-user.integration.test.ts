/**
 * Gitユーザー設定の実Git境界を検証する。
 * @responsibility Gitのincludeと主要・追加Worktreeで実効の本人を読み、欠測を別の値で補わないことを確認する。
 * @trace RFD-IT-001
 * @trace PRL-IT-012
 * @level IT
 * @scope Repository設定、Main/Linked
 * @boundary 実Git。外部通信・AI・Dockerなし。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fixtureGitDistribution } from "../../scripts/sync-fixture-git.ts";
import { getRepository, readGitUser } from "../../src/index.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/** 自己生成したGit Repositoryだけを操作し、終了後に回収する。 */
function fixture(t: test.TestContext) {
  const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");
  assert.equal(getRepository(repositoryRoot).status, "completed");
  const area = createRepositoryTestDirectory("git-user-");
  const root = area.path;
  t.after(area.cleanup);
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], {
      env: fixtureGitEnv(root, args),
      encoding: "utf8",
      windowsHide: true,
      timeout: 10000,
    });
  git("init", "--quiet");
  // 明示local設定でHostの下位設定に結果を依存させない。
  git("config", "user.name", "Fixture User");
  git("config", "user.email", "Fixture@Example.invalid");
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  assert.ok(repository.capability);
  return { root, git, repository: repository.capability };
}

/** 旧事故の順序と外部指定の両方を合成の親子で反証する。@trace RFD-IT-001 */
test("初期化前も親のGit指定を継承した場合も、設定変更先を試験用の子に限る", (t) => {
  const parent = fixture(t);
  const child = path.join(parent.root, "child");
  fs.mkdirSync(child);
  const config = path.join(parent.root, ".git", "config");
  const before = fs.readFileSync(config);
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: child,
      env: fixtureGitEnv(child, args),
      encoding: "utf8",
      windowsHide: true,
      timeout: 10000,
      stdio: "pipe",
    });
  const overrides = {
    GIT_DIR: path.dirname(config),
    GIT_COMMON_DIR: path.dirname(config),
    GIT_WORK_TREE: parent.root,
    GIT_CONFIG: config,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "user.email",
    GIT_CONFIG_VALUE_0: "injected@example.invalid",
    Git_Ceiling_Directories: "",
  };
  const saved = Object.keys(overrides).map(
    (key) => [key, process.env[key]] as const,
  );
  try {
    Object.assign(process.env, overrides);
    assert.throws(() => git("rev-parse", "--show-toplevel"));
    assert.throws(() => git("config", "user.email", "wrong@example.invalid"));
    assert.throws(() => git("init", "--object-format=invalid", "--quiet"));
    assert.throws(() =>
      git(
        "-c",
        "core.autocrlf=false",
        "config",
        "--local",
        "user.email",
        "wrong@example.invalid",
      ),
    );
    assert.deepEqual(fs.readFileSync(config), before);
    git("init", "--quiet", "--template=");
    git("config", "user.email", "child@example.invalid");
    assert.equal(
      git("config", "--get-all", "user.email").trim(),
      "child@example.invalid",
    );
    assert.equal(
      path.resolve(git("rev-parse", "--show-toplevel").trim()),
      child,
    );
    git("remote", "add", "fixture", "./local-only");
    assert.equal(git("remote").trim(), "fixture");
    assert.throws(
      () =>
        fixtureGitEnv(
          path.resolve(import.meta.dirname, "../../../.."),
          "config",
        ),
      /outside_tests/u,
    );
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    assert.deepEqual(fs.readFileSync(config), before);
  }
});

/** ルートだけが一致しても、別の試験の管理領域なら拒否する。@trace RFD-IT-001 */
test("別領域の管理ディレクトリを指すgitfileからは変更できない", (t) => {
  const target = fixture(t);
  const area = createRepositoryTestDirectory("git-user-redirect-");
  t.after(area.cleanup);
  const gitDir = path.join(target.root, ".git");
  const config = path.join(gitDir, "config");
  const before = fs.readFileSync(config);
  fs.writeFileSync(path.join(area.path, ".git"), `gitdir: ${gitDir}\n`);
  for (const command of ["config", "worktree", "branch"]) {
    assert.throws(
      () => fixtureGitEnv(area.path, command),
      /fixture_git_outside_tests/u,
    );
  }
  assert.deepEqual(fs.readFileSync(config), before);
});

/** パッケージ間の実行依存を作らず、同じ境界を維持する。@trace RFD-IT-001 */
test("合成Gitの隔離処理は全配布先で編集元と一致する", () => {
  for (const { file, content } of fixtureGitDistribution())
    assert.equal(
      fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n"),
      content,
      file,
    );
});

/** 実配布先に書かず、生成とリンク拒否を実際の入口で確認する。@trace RFD-IT-001 */
test("合成Git補助の配布は通常ファイルに限る", async (t) => {
  const area = createRepositoryTestDirectory("git-user-sync-");
  t.after(area.cleanup);
  const script = path.join(
    area.path,
    "version-control/scripts/sync-fixture-git.ts",
  );
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.copyFileSync(
    path.resolve(import.meta.dirname, "../../scripts/sync-fixture-git.ts"),
    script,
  );
  const local = (owner: string) =>
    path.join(area.path, owner, "tests/support/fixture-git.ts");
  for (const owner of [
    "version-control",
    "coordinator",
    "crdd-server",
    "workbench-ui",
    "checker",
  ])
    fs.mkdirSync(path.dirname(local(owner)), { recursive: true });
  const target = local("coordinator");
  const sync = () =>
    execFileSync(process.execPath, [script], {
      cwd: area.path,
      timeout: 10000,
      windowsHide: true,
      stdio: "pipe",
    });
  fs.writeFileSync(local("version-control"), "first");
  sync();
  assert.match(fs.readFileSync(target, "utf8"), /first$/u);
  fs.writeFileSync(local("version-control"), "second");
  sync();
  assert.match(fs.readFileSync(target, "utf8"), /second$/u);
  const modified = fs.statSync(target).mtimeMs;
  sync();
  assert.equal(fs.statSync(target).mtimeMs, modified);
  const other = path.join(area.path, "other");
  fs.linkSync(target, other);
  fs.writeFileSync(local("version-control"), "third");
  assert.throws(sync, /fixture_git_distribution_link/u);
  assert.match(fs.readFileSync(other, "utf8"), /second$/u);
  fs.unlinkSync(target);
  await t.test("リンク先が未作成でも書き込まない", (sub) => {
    const missing = path.join(area.path, "missing");
    try {
      fs.symlinkSync(missing, target, "file");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "EPERM")
        return sub.skip("シンボリックリンク作成権限なし");
      throw error;
    }
    try {
      assert.throws(sync, /fixture_git_distribution_link/u);
      assert.equal(fs.lstatSync(missing, { throwIfNoEntry: false }), undefined);
    } finally {
      fs.unlinkSync(target);
    }
  });
});

test("公開APIは有効設定を読み、名前・メール以外を返さない", (t) => {
  const f = fixture(t);
  f.git("config", "credential.helper", "never-execute-this");
  f.git("config", "--add", "user.email", "last@example.invalid");
  assert.deepEqual(readGitUser(f.repository), {
    status: "completed",
    name: "Fixture User",
    email: "last@example.invalid",
  });
  assert.equal(fs.existsSync(path.join(f.root, "never-execute-this")), false);
});

/** 同じ8KiBのProcess出力枠の中で値512文字の旧再拒否だけを除く。 */
test("Git設定の長いnameを量だけでunknownへ変えない", (t) => {
  const f = fixture(t);
  const name = "n".repeat(513);
  f.git("config", "user.name", name);
  assert.deepEqual(readGitUser(f.repository), {
    status: "completed",
    name,
    email: "Fixture@Example.invalid",
  });
});

test("空設定と観測不能は区別し、履歴やAuthor環境へfallbackしない", (t) => {
  const f = fixture(t);
  f.git("config", "user.name", "");
  f.git("config", "user.email", "");
  const before = process.env.GIT_AUTHOR_EMAIL;
  try {
    process.env.GIT_AUTHOR_EMAIL = "ambient@example.invalid";
    assert.deepEqual(readGitUser(f.repository), {
      status: "completed",
      name: null,
      email: null,
    });
  } finally {
    if (before === undefined) delete process.env.GIT_AUTHOR_EMAIL;
    else process.env.GIT_AUTHOR_EMAIL = before;
  }
  fs.appendFileSync(path.join(f.root, ".git/config"), "\n[invalid\n");
  assert.notEqual(readGitUser(f.repository).status, "completed");
});

test("includeとMain/Linkedの実効設定を同じAPIで読む", (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, "file.txt"), "fixture\n");
  f.git("add", "file.txt");
  f.git("-c", "core.hooksPath=NUL", "commit", "--quiet", "-m", "fixture");
  const linked = path.join(f.root, "linked");
  f.git("worktree", "add", "--quiet", "--detach", linked, "HEAD");
  assert.doesNotThrow(() => fixtureGitEnv(linked, "config"));
  const linkedRepository = getRepository(linked);
  assert.ok(linkedRepository.capability);
  assert.equal(readGitUser(linkedRepository.capability).status, "completed");
  assert.deepEqual(readGitUser(linkedRepository.capability), {
    status: "completed",
    name: "Fixture User",
    email: "Fixture@Example.invalid",
  });
  fs.writeFileSync(
    path.join(f.root, "extra.config"),
    "[user]\nemail = included@example.invalid\n",
  );
  // Repository-local includesは既存Layoutが拒否する。globalのincludeだけを新品Homeで検証する。
  f.git("config", "--unset-all", "user.email");
  const home = path.join(f.root, "profile");
  fs.mkdirSync(home);
  fs.writeFileSync(
    path.join(home, ".gitconfig"),
    `[include]\npath = ${JSON.stringify(path.join(f.root, "extra.config").replaceAll("\\", "/"))}\n`,
  );
  const names = ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"];
  const previous = names.map((name) => process.env[name]);
  try {
    for (const name of names) process.env[name] = home;
    assert.deepEqual(readGitUser(f.repository), {
      status: "completed",
      name: "Fixture User",
      email: "included@example.invalid",
    });
  } finally {
    for (const [index, name] of names.entries()) {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    }
  }
});
