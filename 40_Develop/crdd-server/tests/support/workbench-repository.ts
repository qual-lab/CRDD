/**
 * 現行の単体認可で読めるWorkbench用の合成リポジトリを作る。
 * @responsibility 試験が所有するGit・Manifest・概要だけを用意し、実リポジトリの履歴や資格を使わない。
 * @trace ERB-IT-021
 * @trace PPR-IT-019
 * @level IT
 * @boundary ローカルGitと試験専用ディレクトリ。外部通信なし。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";
import { createRepositoryTestDirectory } from "./repository-test-directory.ts";

/** 試験が所有する新品の領域にだけGitの本人情報を設定する。 @trace PPR-IT-019 */
export function initializeLocalFixtureGit(directory: string): void {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)),
  );
  const globalConfig = path.join(directory, "empty-fixture-gitconfig");
  fs.writeFileSync(globalConfig, "", { flag: "wx" });
  const options = {
    cwd: directory,
    env: {
      ...environment,
      GIT_CONFIG_GLOBAL: globalConfig,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_ALLOW_PROTOCOL: "",
      GIT_TERMINAL_PROMPT: "0",
    },
    windowsHide: true,
  };
  execFileSync("git", ["init", "--quiet", "--template="], options);
  execFileSync(
    "git",
    ["config", "--local", "user.email", "fixture@example.invalid"],
    options,
  );
}

/** 現行のManifestと概要を持ち、AI履歴を持たない単体試験を準備する。 @trace ERB-IT-021 */
export function createLocalWorkbenchFixture(context: TestContext) {
  const owned = createRepositoryTestDirectory("workbench-current-storage-");
  let serverMayBeActive = false;
  context.after(() => {
    if (serverMayBeActive)
      throw new Error(`試験Serverの終了を確認できないため保持: ${owned.path}`);
    owned.cleanup();
  });
  const directory = owned.path;
  initializeLocalFixtureGit(directory);
  const projectId = "project.fixture";
  const repositoryId = "repository.fixture";
  const repositoryRole = "development";
  const config = path.join(directory, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      projectId,
      repositoryId,
      repositoryRole,
    }),
    { flag: "wx" },
  );
  const headings = [
    "今どうなっているか",
    "何が危ない、または止まっているか",
    "今、人間が決めることは何か",
    "なぜこの状態・判断になったか",
    "次に何をすべきか",
  ];
  fs.writeFileSync(
    path.join(directory, "PROJECT_CONTEXT.md"),
    `# Project Context\n\nProject ID: ${projectId}\nRepository ID: ${repositoryId}\nRepository Role: ${repositoryRole}\n` +
      headings
        .map(
          (heading, index) =>
            `\n## ${index + 1}. ${heading}\n\n### 結論\n\n合成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
        )
        .join(""),
    { flag: "wx" },
  );
  return {
    directory,
    beforeServerStart() {
      serverMayBeActive = true;
    },
    confirmServerClosed() {
      serverMayBeActive = false;
    },
  };
}
