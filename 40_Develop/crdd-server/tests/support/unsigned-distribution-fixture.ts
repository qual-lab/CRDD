/**
 * 未署名のProduction Moduleを実Checkoutから分離して検証する。
 *
 * @packageDocumentation
 * @responsibility 署名不存在の負例だけをRepository-local試験領域で構築する。
 * @trace PRL-IT-012
 * @trace PRL-ST-001
 * @trace PPR-UT-014
 * @trace PRL-UT-006
 * @scope unsigned、runtime、fixture
 * @boundary 未署名配布fixture→crdd-serverの管理CLI／Module。
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRepositoryTestDirectory } from "./repository-test-directory.ts";

/**
 * 明示未署名のSource配布を構築し、検証後に所有Rootを回収する。
 *
 * @responsibility 実Checkoutの署名・Native・実状態を変更せず負例の前提を固定する。
 * @trace PRL-IT-012
 * @trace PRL-ST-001
 * @trace PPR-UT-014
 * @trace PRL-UT-006
 * @precondition 現Repository Rootと追跡Sourceの実体を確認できる。
 * @stimulus 未署名fixture自身のhelpを実行してから呼出し元の判定を実行する。
 * @observation manifest不存在、help終了、呼出し元結果、終了後Root不存在を観測する。
 * @oracle helpはexit0、各負例は呼出し元のexact Oracleを維持する。
 * @cleanup finallyで確定した専用Rootだけを回収して不存在を確認する。
 * @boundary 試験準備と子Processは発行するが、Task／Provider／Docker処置を許可しない。
 */
export function withUnsignedRuntimeFixture<T>(verify: (root: string) => T): T {
  const repositoryRoot = fs.realpathSync.native(
    path.resolve(import.meta.dirname, "../../../.."),
  );
  const gitRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: repositoryRoot,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  assert.equal(fs.realpathSync.native(gitRoot), repositoryRoot);
  const temporaryRoot = path.join(repositoryRoot, ".crdd-tmp", "tests");
  const area = createRepositoryTestDirectory("unsigned-runtime-");
  const root = area.path;
  assert.equal(path.dirname(root), temporaryRoot);
  try {
    const components = new Set([
      "ai-adapter",
      "coordinator",
      "crdd-server",
      "executor",
      "docker-isolation",
      "lock",
      "document-model",
      "execution-model",
      "configuration-model",
      "access-management",
      "execution-intelligence",
      "version-control",
    ]);
    const deleted = new Set(
      execFileSync("git", ["ls-files", "--deleted", "-z", "40_Develop"], {
        cwd: repositoryRoot,
        encoding: "utf8",
        windowsHide: true,
      })
        .split("\0")
        .filter(Boolean),
    );
    const entries = [
      ...new Set(
        execFileSync(
          "git",
          [
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
            "40_Develop",
          ],
          {
            cwd: repositoryRoot,
            encoding: "utf8",
            windowsHide: true,
          },
        )
          .split("\0")
          .filter(Boolean),
      ),
    ]
      .filter((relative) => !deleted.has(relative))
      .sort();
    for (const relative of entries) {
      const parts = relative.split("/");
      if (
        !components.has(parts[1] ?? "") ||
        parts.some((part) =>
          ["tests", "node_modules", "target"].includes(part),
        ) ||
        !/\.(?:ts|tsx|json)$/u.test(relative)
      )
        continue;
      const source = path.join(repositoryRoot, ...parts);
      assert.equal(fs.lstatSync(source).isSymbolicLink(), false);
      assert.equal(fs.realpathSync.native(source), source);
      const destination = path.join(root, ...parts);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(source, destination);
    }
    const scope = path.join(root, "40_Develop", "node_modules", "@qual-lab");
    fs.mkdirSync(scope, { recursive: true });
    for (const component of components) {
      const owner = path.join(root, "40_Develop", component);
      const manifest = JSON.parse(
        fs.readFileSync(path.join(owner, "package.json"), "utf8"),
      );
      // crdd-serverだけはPackage名そのものが`crdd-`で始まる。
      const packageName =
        component === "crdd-server" ? component : `crdd-${component}`;
      assert.equal(manifest.name, `@qual-lab/${packageName}`);
      const alias = path.join(scope, packageName);
      fs.symlinkSync(
        owner,
        alias,
        process.platform === "win32" ? "junction" : "dir",
      );
      assert.equal(fs.realpathSync.native(alias), owner);
    }
    // crdd-serverの外部依存（express等）は実Checkoutの導入済みModuleを読取りで参照する。
    const serverModules = path.join(
      repositoryRoot,
      "40_Develop",
      "crdd-server",
      "node_modules",
    );
    const serverModulesAlias = path.join(
      root,
      "40_Develop",
      "crdd-server",
      "node_modules",
    );
    fs.symlinkSync(
      serverModules,
      serverModulesAlias,
      process.platform === "win32" ? "junction" : "dir",
    );
    assert.equal(fs.realpathSync.native(serverModulesAlias), serverModules);
    assert.equal(
      fs.existsSync(
        path.join(
          root,
          "template",
          "tools",
          "coordinator",
          "coordinator-package-manifest.json",
        ),
      ),
      false,
    );
    const help = spawnSync(
      process.execPath,
      [
        path.join(root, "40_Develop", "crdd-server", "bin", "crdd-server.ts"),
        "help",
      ],
      {
        cwd: root,
        encoding: "utf8",
        windowsHide: true,
        timeout: 15_000,
      },
    );
    assert.equal(help.error, undefined);
    assert.equal(help.status, 0, help.stderr);
    assert.doesNotMatch(help.stdout, /crdd-server run task/u);
    return verify(root);
  } finally {
    // 実Checkoutの外部依存を指す接続点は、Root全体の削除より先に接続点だけを外す。
    const serverModulesAlias = path.join(
      root,
      "40_Develop",
      "crdd-server",
      "node_modules",
    );
    if (fs.lstatSync(serverModulesAlias, { throwIfNoEntry: false }))
      fs.rmdirSync(serverModulesAlias);
    area.cleanup();
  }
}
