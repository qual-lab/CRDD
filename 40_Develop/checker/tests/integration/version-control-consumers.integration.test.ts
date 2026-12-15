/**
 * Checker自身のVersion Control利用境界と配布入口の接続を回帰確認する。
 * @packageDocumentation
 * @responsibility Checkerが文書検査で公開Packageの入口だけを使い、配布入口が同じbinへ接続することを確認する。
 * @trace RCM-IT-004
 * @level IT
 * @scope Checker自身のSourceと配布入口。ツール群全体のConsumer集合は扱わない。
 * @boundary Source読取りのみ。Git操作・保存・AI・Dockerなし。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/**
 * CheckerのVersion Control接続と配布入口を検証する。
 *
 * @responsibility Checkerが公開Package名でVersion Controlを使い、配布入口が同じCheckerのbinを読み込むことを確認する。
 * @trace RCM-IT-004
 * @precondition Checkerの文書検査Sourceと`template/tools/crdd-check.ts`を読める。
 * @stimulus 両Fileの本文をデータとして読む。
 * @observation import指定子の文字列。
 * @oracle 文書検査は`@qual-lab/crdd-version-control`からimportし、Version Controlの`src/index.ts`への相対importを持たない。配布入口は`40_Develop/checker/bin/checker.ts`を相対importする。
 * @cleanup N/A: 読取りだけで資源を作らない。
 * @boundary RCM-IT-004=Direct Boundary: Checker Source→Version Control公開入口
 */
test("Checkerは同じ基準版RootのVersion Control公開入口だけを使う", () => {
  const checkerSource = fs.readFileSync(
    path.join(
      repositoryRoot,
      "40_Develop",
      "checker",
      "src",
      "repository",
      "document.ts",
    ),
    "utf8",
  );
  assert.equal(checkerSource.includes('from "../../src/index.ts"'), false);
  assert.equal(
    checkerSource.includes('from "@qual-lab/crdd-version-control"'),
    true,
  );
  const distributedEntry = fs.readFileSync(
    path.join(repositoryRoot, "template", "tools", "crdd-check.ts"),
    "utf8",
  );
  assert.equal(
    distributedEntry.includes(
      'import "../../40_Develop/checker/bin/checker.ts";',
    ),
    true,
  );
});
