/**
 * 試験台帳・symbol.json・品質定義の成果物関係、40_Develop構造とChecker自身の契約を確認する。
 *
 * @packageDocumentation
 * @responsibility 台帳・ID・Owner・Path・既存公開接続を照合し、ツール群のコード内部の規約は走査しない。
 * @trace RCM-IT-005
 * @trace RCM-IT-015
 * @level IT
 * @scope 成果物関係、40_Develop構造、Checker内部接続
 * @boundary RCM-IT-005=Direct Boundary: Producer→Consumer
 */
import assert from "node:assert/strict";

import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  parseRealitySymbolManifest,
  type RealitySymbolManifest,
} from "@qual-lab/crdd-document-model";

const checkerRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const repositoryRoot = path.resolve(checkerRoot, "../..");

const ARCHITECTURE_ID = /^ARCH-[0-9]{6}$/u;

const TEST_LEVEL_CODE = Object.freeze({
  unit: "UT",
  integration: "IT",
  system: "ST",
  acceptance: "UAT",
});

/**
 * collectCanonicalArchitectureIdsのTest準備責務を実行する。
 *
 * @responsibility collectCanonicalArchitectureIdsがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus collectCanonicalArchitectureIdsを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 06_Architecture/Definitions配下でarchitecture_definition.mdを持つARCH-NNNNNN形式Directory名の空でない集合を返し、定義File欠落時は失敗する。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function collectCanonicalArchitectureIds(): ReadonlySet<string> {
  const definitionsRoot = path.join(
    repositoryRoot,
    "06_Architecture",
    "Definitions",
  );
  const identifiers = new Set<string>();
  for (const entry of fs.readdirSync(definitionsRoot, {
    withFileTypes: true,
  })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    if (!ARCHITECTURE_ID.test(entry.name)) continue;
    const definition = path.join(
      definitionsRoot,
      entry.name,
      "architecture_definition.md",
    );
    assert.equal(
      fs.existsSync(definition),
      true,
      `Architecture definition missing: ${entry.name}`,
    );
    identifiers.add(entry.name);
  }
  assert.ok(
    identifiers.size > 0,
    "Architecture definition population is empty",
  );
  return identifiers;
}

const canonicalArchitectureIds = collectCanonicalArchitectureIds();

/**
 * collectCanonicalQualityLocalItemsのTest準備責務を実行する。
 *
 * @responsibility collectCanonicalQualityLocalItemsがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus collectCanonicalQualityLocalItemsを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 07_Quality/Definitions配下のquality_definition.mdから表のLocal Item IDと定義Directory名の空でない対応を返し、同じIDを複数定義が宣言すると失敗する。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function collectCanonicalQualityLocalItems(): ReadonlyMap<string, string> {
  const definitionsRoot = path.join(
    repositoryRoot,
    "07_Quality",
    "Definitions",
  );
  const identifiers = new Map<string, string>();
  for (const entry of fs.readdirSync(definitionsRoot, {
    withFileTypes: true,
  })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const definitionPath = path.join(
      definitionsRoot,
      entry.name,
      "quality_definition.md",
    );
    if (!fs.existsSync(definitionPath)) continue;
    const source = fs.readFileSync(definitionPath, "utf8");
    for (const match of source.matchAll(
      /^\| `([A-Z]{3}-(?:UT|IT|ST|UAT)-[0-9]{3})` \|/gmu,
    )) {
      const localItemId = match[1];
      const existingOwner = identifiers.get(localItemId);
      assert.ok(
        existingOwner === undefined || existingOwner === entry.name,
        `Quality Local Item is declared by multiple definitions: ${localItemId}`,
      );
      identifiers.set(localItemId, entry.name);
    }
  }
  assert.ok(identifiers.size > 0, "Quality Local Item population is empty");
  return identifiers;
}

const canonicalQualityLocalItems = collectCanonicalQualityLocalItems();

/**
 * 文書受付と工程別Repository観測の分離を検証する。
 * @responsibility 公開受付、観測Ownerと工程接続を全数確認する。
 * @trace RCM-IT-005
 * @precondition 実Sourceを読取りできる。
 * @stimulus 公開入口・CLI・Repository編成・工程観測の実体を読む。
 * @observation Import先、公開関数と工程呼出しを取得する。
 * @oracle 受付は文書意味・工程実装を持たず、Repository編成が専用Ownerへ接続する。
 * @cleanup N/A: 読取り専用。
 * @boundary RCM-IT-005=Direct Boundary: 試験→Checker公開・内部接続
 */
test("Checker文書受付は工程別Repository観測へ接続する", () => {
  const command = fs.readFileSync(
    path.join(checkerRoot, "src/cli/document.ts"),
    "utf8",
  );
  const repository = fs.readFileSync(
    path.join(checkerRoot, "src/repository/document.ts"),
    "utf8",
  );
  assert.match(command, /inspectDocumentRepository\(/u);
  assert.doesNotMatch(
    command,
    /function check[A-Z]|parseQualityDefinition|parseUiDefinition/u,
  );
  for (const [module, name] of [
    ["project-context", "inspectProjectContextRepository"],
    ["work-lifecycle", "inspectWorkLifecycleRepository"],
    ["discovery-ux", "inspectDiscoveryUxRepository"],
    ["ia", "inspectIaRepository"],
    ["ui", "inspectUiRepository"],
    ["spec", "inspectSpecRepository"],
    ["architecture", "inspectArchitectureRepository"],
    ["quality", "inspectQualityRepository"],
  ]) {
    const source = fs.readFileSync(
      path.join(checkerRoot, "src/repository", `${module}.ts`),
      "utf8",
    );
    assert.match(source, new RegExp(`export function ${name}\\(`, "u"));
    assert.match(repository, new RegExp(`${name}\\(`, "u"));
  }
});

/**
 * collectFilesのTest準備責務を実行する。
 *
 * @responsibility collectFilesがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus collectFilesを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle node_modulesとdistを除外して指定Root配下の通常File Pathを再帰的に返し、symbolic directoryや通常File以外の実体があれば失敗する。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function collectFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") {
      assertGeneratedTargetDirectory(path.join(root, entry.name));
      continue;
    }
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) {
      assert.equal(
        entry.isSymbolicLink(),
        false,
        `symbolic directory: ${target}`,
      );
      files.push(...collectFiles(target));
      continue;
    }
    assert.ok(entry.isFile(), `unsupported filesystem entry: ${target}`);
    files.push(target);
  }
  return files;
}

/**
 * assertGeneratedTargetDirectoryのTest準備責務を実行する。
 *
 * @responsibility assertGeneratedTargetDirectoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus assertGeneratedTargetDirectoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 対象がsymbolic linkでない実Directoryであれば何も返さず、そうでなければ失敗する。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function assertGeneratedTargetDirectory(target: string): void {
  const metadata = fs.lstatSync(target);
  assert.equal(metadata.isSymbolicLink(), false, `symbolic target: ${target}`);
  assert.equal(metadata.isDirectory(), true, `non-directory target: ${target}`);
}

/**
 * isContainedPathのTest準備責務を実行する。
 *
 * @responsibility isContainedPathがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus isContainedPathを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 候補PathがRootと同一又はその配下ならtrue、Root外ならfalseを返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function isContainedPath(candidate: string, root: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

/**
 * resolveOwnedFileのTest準備責務を実行する。
 *
 * @responsibility resolveOwnedFileがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus resolveOwnedFileを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle symbolic linkでない通常Fileで、.d.tsでもnode_modules配下でもなく所有Root内にある場合だけ実Pathを返し、それ以外は失敗する。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
function resolveOwnedFile(
  file: string,
  ownershipRoots: readonly string[],
): string {
  const stats = fs.lstatSync(file);
  assert.equal(stats.isSymbolicLink(), false, `symbolic source: ${file}`);
  assert.equal(stats.isFile(), true, `non-file source: ${file}`);
  const resolved = fs.realpathSync.native(file);
  assert.equal(
    resolved.endsWith(".d.ts"),
    false,
    `declaration source: ${resolved}`,
  );
  assert.equal(resolved.includes(`${path.sep}node_modules${path.sep}`), false);
  assert.ok(
    ownershipRoots.some((root) =>
      isContainedPath(resolved, fs.realpathSync.native(root)),
    ),
    `source outside owned roots: ${resolved}`,
  );
  return resolved;
}

/**
 * Package所有の検証済みManifestと検証Toolのexact Sourceを取得する。
 * @responsibility ManifestとTool Pathの実在・所有範囲・登録の一意性を検証する。
 * @trace RCM-IT-005
 * @precondition 指定Rootは現Package又は自己生成した局所fixtureである。
 * @stimulus 各symbol.jsonを既存Domain Validatorへ渡し、Toolの通常File実体を照合する。
 * @observation 検証済みManifestと同Package内の重複しないTool実Path。
 * @oracle 無効Manifest、別Packageへのalias、同Tool Pathの異種又は重複登録は拒否する。
 * @cleanup N/A: 読取りだけでSourceやManifestを変更しない。
 * @boundary RCM-IT-005=Direct Boundary: ManifestとFilesystem→登録実体・所有範囲の照合。
 */
function collectVerifiedSymbolManifests(
  subsystemRoots: readonly string[],
): Readonly<{
  manifests: ReadonlyMap<string, RealitySymbolManifest>;
  verificationToolPaths: ReadonlySet<string>;
}> {
  const manifests = new Map<string, RealitySymbolManifest>();
  const verificationToolPaths = new Set<string>();
  for (const subsystemRoot of subsystemRoots) {
    const subsystem = path.basename(subsystemRoot);
    const rootStats = fs.lstatSync(subsystemRoot);
    assert.ok(rootStats.isDirectory() && !rootStats.isSymbolicLink());
    const realRoot = fs.realpathSync.native(subsystemRoot);
    assert.equal(realRoot, path.resolve(subsystemRoot), "aliased Package Root");
    const manifestPath = path.join(subsystemRoot, "symbol.json");
    const realManifestPath = resolveOwnedFile(manifestPath, subsystemRoots);
    assert.ok(isContainedPath(realManifestPath, realRoot));
    assert.equal(realManifestPath, manifestPath, "aliased Manifest Path");
    const outcome = parseRealitySymbolManifest(
      JSON.parse(fs.readFileSync(realManifestPath, "utf8")),
      `${subsystem}/symbol.json`,
    );
    assert.equal(outcome.status, "complete", `invalid Manifest: ${subsystem}`);
    assert.ok(outcome.result);
    assert.equal(outcome.issues.length, 0);
    assert.equal(outcome.result.subsystem, subsystem);
    manifests.set(subsystem, outcome.result);
    for (const symbol of outcome.result.symbols) {
      for (const id of symbol.archIds ?? [])
        assert.ok(
          canonicalArchitectureIds.has(id),
          `Unknown Architecture relation: ${id}`,
        );
      if (symbol.kind !== "verification-tool") continue;
      assert.equal(
        outcome.result.symbols.filter(
          (candidate) => candidate.path === symbol.path,
        ).length,
        1,
        `Tool Path must have one classification: ${symbol.path}`,
      );
      const toolPath = path.join(realRoot, symbol.path);
      const realToolPath = resolveOwnedFile(toolPath, subsystemRoots);
      assert.ok(
        isContainedPath(realToolPath, realRoot),
        "Tool outside Package",
      );
      assert.equal(realToolPath, toolPath, "aliased Tool Path");
      assert.equal(verificationToolPaths.has(realToolPath), false);
      verificationToolPaths.add(realToolPath);
    }
  }
  return { manifests, verificationToolPaths };
}

const verifiedSymbolSources = collectVerifiedSymbolManifests(
  fs
    .readdirSync(path.join(repositoryRoot, "40_Develop"), {
      withFileTypes: true,
    })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => path.join(repositoryRoot, "40_Develop", entry.name))
    .filter((root) => fs.existsSync(path.join(root, "symbol.json"))),
);

/**
 * 40_Develop配下のREADMEを拒否し、説明の正本分離を維持するを検証する。
 *
 * @responsibility 40_Develop配下のREADMEを拒否し、説明の正本分離を維持するの合否判定を所有する。
 * @trace RCM-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 40_Develop配下のREADMEを拒否し、説明の正本分離を維持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle 40_Develop配下にREADME.mdが一件もなく、Repository RootのREADME.mdは通常Fileとして存在する。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
test("40_Develop配下のREADMEを拒否し、説明の正本分離を維持する", () => {
  assert.deepEqual(
    collectFiles(path.join(repositoryRoot, "40_Develop")).filter(
      (file) => path.basename(file) === "README.md",
    ),
    [],
  );
  assert.ok(fs.lstatSync(path.join(repositoryRoot, "README.md")).isFile());
});

/**
 * 各Tool packageの再生成可能な依存DirectoryをGit対象から除外するを検証する。
 *
 * @responsibility 各Tool packageの再生成可能な依存DirectoryをGit対象から除外するの合否判定を所有する。
 * @trace RCM-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 各Tool packageの再生成可能な依存DirectoryをGit対象から除外するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Repository Rootの.gitignoreが全階層のnode_modulesを除外する行を含む。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
test("各Tool packageの再生成可能な依存DirectoryをGit対象から除外する", () => {
  const ignoreRules = fs
    .readFileSync(path.join(repositoryRoot, ".gitignore"), "utf8")
    .split(/\r?\n/u);
  assert.ok(
    ignoreRules.includes("**/node_modules/"),
    "Repository Rootの.gitignoreは全階層のnode_modulesを除外する",
  );
});

/**
 * 登録された試験・検証ToolとQuality義務の成果物関係を照合する。
 *
 * @responsibility Catalog、Symbol Manifest、QA定義のID・Owner・Path・段階と参照集合を照合する。
 * @trace RCM-IT-005
 * @precondition Test Catalog、Quality Definitionおよび各Subsystemのsymbol.jsonが読取り可能である。
 * @stimulus 登録済み試験と検証Toolの台帳・定義・実在Pathを照合する。
 * @observation 登録件数、ID、段階、QA関係、verifiesとPathの解決結果。
 * @oracle 同じOwner・実在Pathで一意に登録され、Local ItemとQA・試験段階が一致する。コード内部や実行成功は証明しない。
 * @cleanup N/A: 読取り専用検査でありRepositoryを変更しない。
 * @boundary RCM-IT-005=Direct Boundary: checker Test Source→対象契約
 */
test("Test Catalog・Symbol・Quality Local Itemの成果物関係を照合する", () => {
  const catalog = JSON.parse(
    fs.readFileSync(
      path.join(repositoryRoot, "07_Quality", "Registry", "test-catalog.json"),
      "utf8",
    ),
  ) as {
    readonly tests: readonly {
      readonly id: string;
      readonly owner: string;
      readonly level: keyof typeof TEST_LEVEL_CODE;
      readonly path: string;
      readonly humanInput: boolean;
    }[];
  };
  assert.ok(catalog.tests.length > 0, "Test Catalog population is empty");
  const manifests = verifiedSymbolSources.manifests;
  const headerTargets = catalog.tests.map((entry) => ({
    ...entry,
    verificationTool: false,
  }));
  for (const [owner, manifest] of manifests) {
    for (const symbol of manifest.symbols) {
      if (symbol.kind !== "verification-tool") continue;
      assert.ok(Array.isArray(symbol.localTestIds));
      const levels = new Set(
        symbol.localTestIds.map((id) => String(id).split("-")[1]),
      );
      assert.equal(
        levels.size,
        1,
        `Tool relation level must be exact: ${symbol.symbolId}`,
      );
      const level = Object.entries(TEST_LEVEL_CODE).find(([, code]) =>
        levels.has(code),
      )?.[0];
      assert.ok(level, `Tool relation level missing: ${symbol.symbolId}`);
      assert.equal(typeof symbol.path, "string");
      headerTargets.push({
        id: String(symbol.symbolId),
        owner,
        level: level as keyof typeof TEST_LEVEL_CODE,
        path: `40_Develop/${owner}/${symbol.path}`,
        humanInput: false,
        verificationTool: true,
      });
    }
  }
  for (const catalogTest of headerTargets) {
    const expectedLevel = TEST_LEVEL_CODE[catalogTest.level];
    assert.ok(expectedLevel, `Unsupported test level: ${catalogTest.id}`);
    const manifest = manifests.get(catalogTest.owner);
    assert.ok(manifest, `Verified Manifest missing: ${catalogTest.owner}`);
    const relativePath = catalogTest.path.replace(
      `40_Develop/${catalogTest.owner}/`,
      "",
    );
    const symbols = manifest.symbols.filter(
      (symbol) =>
        symbol.kind ===
          (catalogTest.verificationTool ? "verification-tool" : "test-suite") &&
        symbol.path === relativePath,
    );
    resolveOwnedFile(path.join(repositoryRoot, catalogTest.path), [
      path.join(repositoryRoot, "40_Develop", catalogTest.owner),
    ]);
    // 人間操作だけの未接続計画を実装済み試験へ昇格しない。登録済みなら通常どおり照合する。
    if (catalogTest.humanInput && symbols.length === 0) {
      continue;
    }
    assert.equal(
      symbols.length,
      1,
      `Test Symbol must be exact: ${catalogTest.id}`,
    );
    const localTestIds = symbols[0]?.localTestIds;
    assert.ok(
      Array.isArray(localTestIds),
      `Test Symbol localTestIds missing: ${catalogTest.id}`,
    );
    assert.ok(
      localTestIds.length > 0,
      `Test Symbol Local Item missing: ${catalogTest.id}`,
    );
    const normalizedLocalTestIds = [
      ...new Set(localTestIds.map(String)),
    ].sort();
    assert.equal(
      localTestIds.length,
      normalizedLocalTestIds.length,
      `Test Symbol Local Items must be unique: ${catalogTest.id}`,
    );
    const qaIds = [
      ...new Set(
        normalizedLocalTestIds.map((localTestId) => {
          assert.equal(
            localTestId.split("-")[1],
            expectedLevel,
            `Test Symbol level mismatch: ${catalogTest.id}`,
          );
          const qaId = canonicalQualityLocalItems.get(localTestId);
          assert.ok(
            qaId,
            `Test Symbol Local Item not found: ${catalogTest.id}`,
          );
          return qaId;
        }),
      ),
    ].sort();
    assert.deepEqual(
      [...(symbols[0]?.qaIds ?? [])].sort(),
      qaIds,
      `Test Symbol QA relation mismatch: ${catalogTest.id}`,
    );
    assert.ok(
      Array.isArray(symbols[0]?.verifies) &&
        (catalogTest.verificationTool ||
        symbols[0].verificationTarget === "environment"
          ? symbols[0].verifies.length === 0
          : symbols[0].verifies.length > 0),
      `Test Symbol implementation relation missing: ${catalogTest.id}`,
    );
  }
});

/**
 * 検証Toolの台帳は言語を解析せず、関係と用途限定Pathを検査する。
 * @responsibility 言語の追加をSource parserの追加へ結び付けず、製品実装との混在は拒否する。
 * @trace RCM-IT-015
 * @precondition QA関係だけを持つ合成Manifestを使用する。
 * @stimulus TS・Rust・PythonのTool Path、製品srcと越境Pathを渡す。
 * @observation Manifestのcomplete／invalid。
 * @oracle 既知言語一覧に依存せずTool関係を受理し、禁止Path・ARCH混在を拒否する。
 * @cleanup N/A: 合成値だけでファイル作成・実行なし。
 * @boundary RCM-IT-015=Direct Boundary: Manifest入力からDomainの構造検査。
 */
test("検証Toolの成果物関係は言語非依存で禁止Pathと関係混在を拒否する", () => {
  const tool = {
    symbolId: "fixture.tool",
    kind: "verification-tool",
    path: "scripts/tool.py",
    qaIds: ["QA-000006"],
    localTestIds: ["ERB-UT-023"],
    verifies: [],
  };
  const inspect = (symbol: unknown) =>
    parseRealitySymbolManifest(
      {
        contract: "crdd/reality-symbol-manifest",
        subsystem: "fixture",
        symbols: [symbol],
      },
      "fixture/symbol.json",
    );
  for (const extension of ["ts", "rs", "py"])
    assert.equal(
      inspect({ ...tool, path: `scripts/tool.${extension}` }).status,
      "complete",
    );
  for (const symbol of [
    { ...tool, path: "src/tool.py" },
    { ...tool, path: "scripts/../tool.py" },
    { ...tool, archIds: ["ARCH-000008"] },
    { ...tool, verifies: ["fixture.source"] },
  ])
    assert.equal(inspect(symbol).status, "invalid");
});
