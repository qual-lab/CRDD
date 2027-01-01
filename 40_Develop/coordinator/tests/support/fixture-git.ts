// 自動生成・編集禁止。version-control/scripts/sync-fixture-git.ts で再生成。
/**
 * 合成リポジトリ用のGit子プロセス境界。製品のGit設定読取りには使用しない。
 * @packageDocumentation
 * @trace PRL-IT-013
 * @level IT
 * @scope 試験用リポジトリの初期化・設定・操作。
 * @responsibility 親の設定・探索経路を切り、設定変更先を試験領域内で照合する。
 * @boundary 所有する一時領域で固定したGit引数を使う試験専用。任意コマンドの実行器ではない。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { devNull } from "node:os";
import path from "node:path";

const tests = path.resolve(import.meta.dirname, "../../../../.crdd-tmp/tests");

/** 所有範囲外への解決やリンクを拒否する。@trace PRL-IT-013 */
function ownedPath(root: string, target: string) {
  const real = fs.realpathSync.native(target);
  const relative = path.relative(root, real);
  if (
    !path.isAbsolute(target) ||
    path.resolve(target) !== real ||
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  )
    throw new Error("fixture_git_outside_tests");
  return relative;
}

/**
 * 各起動の直前に作る。固定コマンド名または試験の引数列を受け取る。
 * @trace PRL-IT-013
 * @precondition 初期化・複製先も含め、呼出し元が生成した試験専用ディレクトリ。
 * @oracle 初期化前、親への遡及、別の管理領域を指すgitfileでは設定を書かない。
 */
export function fixtureGitEnv(
  directory: string,
  args: string | readonly string[],
): NodeJS.ProcessEnv {
  const relative = ownedPath(tests, directory);
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) =>
        /^(systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|lang|lc_all|language)$/iu.test(
          key,
        ),
      ),
    ),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : devNull,
    GIT_CEILING_DIRECTORIES: path.dirname(directory),
    GIT_TERMINAL_PROMPT: "0",
  };
  const argv = typeof args === "string" ? [args] : args;
  let index = 0;
  while (argv[index] === "-c") index += 2;
  const command = argv[index];
  if (!command) throw new Error("fixture_git_command_missing");
  if (
    ["config", "remote", "push", "submodule", "worktree", "branch"].includes(
      command,
    )
  ) {
    const [area] = relative.split(path.sep);
    if (!area) throw new Error("fixture_git_owner_missing");
    const owner = path.join(tests, area);
    const [top, git, common] = execFileSync(
      "git",
      [
        "rev-parse",
        "--path-format=absolute",
        "--show-toplevel",
        "--absolute-git-dir",
        "--git-common-dir",
      ],
      {
        cwd: directory,
        env,
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
        stdio: "pipe",
      },
    )
      .trimEnd()
      .split(/\r?\n/u);
    if (!top || !git || !common || path.resolve(top) !== directory)
      throw new Error("fixture_git_root_mismatch");
    ownedPath(owner, git);
    ownedPath(owner, common);
    const config = path.join(common, "config");
    ownedPath(owner, config);
    const file = fs.lstatSync(config);
    if (!file.isFile() || file.nlink !== 1)
      throw new Error("fixture_git_config_invalid");
  }
  return env;
}
