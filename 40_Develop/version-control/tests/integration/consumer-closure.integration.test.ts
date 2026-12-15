/**
 * version-control:integration:consumer-closureの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility version-control:integration:consumer-closureが所有する検証責務を実行する。
 * @trace RCM-IT-004
 * @level IT
 * @scope version-control、consumer-closure
 * @boundary RCM-IT-004=Related 2 Blocks: 旧Consumer→新Contract→完成Gate
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getRepository } from "../../src/location.ts";

/**
 * publicExportNamesのTest準備責務を実行する。
 *
 * @responsibility publicExportNamesがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus publicExportNamesを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-004=Direct Boundary: version-control Test Source→対象契約
 */
function publicExportNames(source: string): readonly string[] {
  const names: string[] = [];
  for (const block of source.matchAll(
    /export\s+(?:type\s+)?\{([\s\S]*?)\}\s*from/gu,
  ))
    for (const raw of block[1]?.split(",") ?? []) {
      const normalized = raw.trim().replace(/^type\s+/u, "");
      if (normalized.length > 0)
        names.push(normalized.split(/\s+as\s+/u).at(-1) ?? normalized);
    }
  return [...new Set(names)].sort();
}

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/**
 * Repository Locationの公開ProjectionにGit固有語彙を出さないを検証する。
 *
 * @responsibility Repository Locationの公開ProjectionにGit固有語彙を出さないの合否判定を所有する。
 * @trace RCM-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository Locationの公開ProjectionにGit固有語彙を出さないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-004=Direct Boundary: version-control Test Source→対象契約
 */
test("Repository Locationの公開ProjectionにGit固有語彙を出さない", () => {
  const observed = getRepository(repositoryRoot);
  assert.equal(observed.status, "completed");
  assert.ok(observed.capability);
  const projection = JSON.stringify(observed.capability);
  for (const term of ["commit", "tree", "index", "worktree", "staged"])
    assert.equal(projection.toLocaleLowerCase("en-US").includes(term), false);
});

/**
 * Version Controlの公開SymbolはArchitectureの現行集合と完全一致するを検証する。
 *
 * @responsibility Version Controlの公開SymbolはArchitectureの現行集合と完全一致するの合否判定を所有する。
 * @trace RCM-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Version Controlの公開SymbolはArchitectureの現行集合と完全一致するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-004=Direct Boundary: version-control Test Source→対象契約
 */
test("Version Controlの公開SymbolはArchitectureの現行集合と完全一致する", () => {
  const source = fs.readFileSync(
    path.join(
      repositoryRoot,
      "40_Develop",
      "version-control",
      "src",
      "index.ts",
    ),
    "utf8",
  );
  const architecture = fs.readFileSync(
    path.join(
      repositoryRoot,
      "06_Architecture",
      "Details",
      "version-control",
      "01_Architecture.md",
    ),
    "utf8",
  );
  const section = /### 3\.1 現行公開Symbol\r?\n([\s\S]*?)\r?\n### 3\.2/u.exec(
    architecture,
  )?.[1];
  assert.ok(section, "Version Control Architectureの公開Symbol節");
  const symbolTable = section
    .split(/\r?\n/u)
    .filter((line) => line.startsWith("|"))
    .join("\n");
  const declaredExports = [
    ...symbolTable.matchAll(/`([A-Za-z][A-Za-z0-9_]*)`/gu),
  ]
    .map((match) => match[1] ?? "")
    .filter(Boolean)
    .sort();
  assert.deepEqual(publicExportNames(source), declaredExports);

  const narrowEntrypoints = [
    {
      heading: "Repository Observation",
      sourcePath: "40_Develop/version-control/src/index.ts",
    },
    {
      heading: "Repository Identity",
      sourcePath: "40_Develop/version-control/src/index.ts",
    },
  ] as const;
  for (const entrypoint of narrowEntrypoints) {
    const narrowSource = fs.readFileSync(
      path.join(repositoryRoot, entrypoint.sourcePath),
      "utf8",
    );
    const narrowSection = new RegExp(
      `#### ${entrypoint.heading}\\r?\\n([\\s\\S]*?)(?:\\r?\\n#### |\\r?\\n## 4\\.)`,
      "u",
    ).exec(architecture)?.[1];
    assert.ok(narrowSection, `${entrypoint.heading}の公開Symbol節`);
    const narrowDeclaredExports = [
      ...narrowSection.matchAll(/`([A-Za-z][A-Za-z0-9_]*)`/gu),
    ]
      .map((match) => match[1] ?? "")
      .filter(Boolean)
      .sort();
    const rootNames = publicExportNames(narrowSource);
    for (const name of narrowDeclaredExports)
      assert.ok(rootNames.includes(name), `${entrypoint.heading}: ${name}`);
  }
});
