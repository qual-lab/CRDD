/**
 * 合成Gitの試験補助を、実行依存を持てない利用先へ静的配布する。
 * @packageDocumentation
 * @trace ARCH-000002
 * @responsibility 編集元と固定配布先の対応、生成内容の照合。
 * @boundary 手動実行時のみ配布する。通常試験では読取りのみ。
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const local = "tests/support/fixture-git.ts";

/** 正本の実装を変えずに試験の追跡先だけを配布先へ合わせる。@trace ARCH-000002 */
export function fixtureGitDistribution() {
  const source = fs.readFileSync(
    path.join(root, "version-control", local),
    "utf8",
  );
  const targets = [
    ["coordinator", "PRL-IT-013", "IT"],
    ["crdd-server", "PRL-IT-005", "IT"],
    ["workbench-ui", "RFD-ST-016", "ST"],
    ["checker", "AUH-IT-003", "IT"],
  ] as const;
  return targets.map(([owner, trace, level]) => ({
    file: path.join(root, owner, local),
    content:
      "// 自動生成・編集禁止。version-control/scripts/sync-fixture-git.ts で再生成。\n" +
      source
        .replaceAll("\r\n", "\n")
        .replaceAll("RFD-IT-001", trace)
        .replace("@level IT", `@level ${level}`),
  }));
}

if (import.meta.main) {
  for (const { file, content } of fixtureGitDistribution()) {
    if (fs.realpathSync.native(path.dirname(file)) !== path.dirname(file))
      throw new Error("fixture_git_distribution_redirected");
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat) {
      if (!stat.isFile() || stat.nlink !== 1)
        throw new Error("fixture_git_distribution_link");
      if (fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n") === content)
        continue;
    }
    fs.writeFileSync(file, content, { flag: stat ? "w" : "wx" });
  }
}
