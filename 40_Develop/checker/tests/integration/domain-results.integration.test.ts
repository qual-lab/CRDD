/**
 * Domainの実結果を本番の検査・公開結果へ接続する。
 *
 * @packageDocumentation
 * @responsibility Schema不正・Graph部分成立・実Source欠測を診断と既存終了値へ搬送することを確認する。
 * @trace RCM-IT-011
 * @level IT
 * @scope domain-results、pipeline、public-entry
 * @boundary RCM-IT-011=Related 2 Blocks: Domainの実Producer→Checker検査・公開API→合成Repository。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  inspectDocumentRelations,
  observeRealitySymbolRepository,
  parseArtifact,
} from "@qual-lab/crdd-document-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import { runChecker, runSemanticCoverage } from "../../src/index.ts";
import { inspectRealityRepository } from "../../src/repository/reality.ts";
import { mapArtifactDomainIssueToCheckerFinding } from "../../src/report/convert.ts";
import { mapRealityDomainIssueToCheckerFinding } from "../../src/report/reality.ts";
import { mapSemanticDomainIssueToDiagnostic } from "../../src/report/semantic.ts";

/**
 * Repository内の専用Git試験領域を構築して回収する。
 *
 * @responsibility この呼出しが作ったexact Rootだけを試験へ渡し、終了後の不存在を確認する。
 * @trace RCM-IT-011
 * @precondition 実CRDD Repository内の試験Fileから起動する。
 * @stimulus 合成Rootを作成しcallbackを同期実行する。
 * @observation callbackのassertionとRoot不存在を確認する。
 * @oracle 正常・例外のどちらも自己生成Root以外を変更しない。
 * @cleanup finallyで自己生成Rootを削除し不存在を確認する。
 * @boundary RCM-IT-011=Direct Boundary: 試験→Git初期化・Filesystem。
 */
function withRepository(runOperation: (root: string) => void): void {
  const repository = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../..",
  );
  const parent = path.join(repository, ".crdd", "tests");
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, "domain-results-"));
  try {
    execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
    for (const folder of [
      "01_Discovery",
      "02_UX",
      "03_IA",
      "04_UI",
      "05_SPEC",
      "06_Architecture",
      "07_Quality",
      "19_Workflows",
      "40_Develop",
      "99_Roadmap",
    ])
      fs.mkdirSync(path.join(root, folder));
    runOperation(root);
  } finally {
    assert.equal(path.dirname(root), parent);
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  }
}

/**
 * Schemaの不正とGraphの部分成立をDomain検査と本番変換へ接続する。
 *
 * @responsibility 実Producerのstatus・result・Issueと本番診断を対応付ける。
 * @trace RCM-IT-011
 * @precondition 同じIDを持つ二Sourceと必須Section欠落を用意する。
 * @stimulus Domain公開ProducerとDomain検査と本番変換へ同じ入力を渡す。
 * @observation invalid／partial、結果有無、診断全fieldと利用可能なGraphを取得する。
 * @oracle 不正Schemaの診断と部分Graphの診断を保持し、Graph自体を結果に保持する。
 * @cleanup N/A: Process内の不変入力だけを使う。
 * @boundary RCM-IT-011=Direct Boundary: Domain公開Producer→Domain検査と本番変換。
 */
test("実Schema不正とGraph部分成立はDomain検査と本番変換の診断へ届く", () => {
  const sources = ["one.md", "two.md"].map((path) => ({
    path,
    content: "# REQ-000001\n要求ID: REQ-000001\n",
  }));
  const artifacts = sources.map((source) => parseArtifact(source).result);
  const schema = {
    id: "fixed",
    matches: () => true,
    requiredSections: ["Checklist"],
  };
  const schemaResults = sources.map((source) =>
    parseArtifact(source, { schemas: [schema] }),
  );
  assert.ok(
    schemaResults.every(
      ({ status, result }) => status === "partial" && result !== null,
    ),
  );
  const graphIssues = inspectDocumentRelations({
    kind: "artifact_relations",
    artifacts,
  });
  assert.equal(graphIssues.length, 1);
  const result = parseArtifactModels({ sources, schemas: [schema] });
  assert.deepEqual(
    result.issues.map(mapArtifactDomainIssueToCheckerFinding),
    [...schemaResults.flatMap(({ issues }) => issues), ...graphIssues].map(
      mapArtifactDomainIssueToCheckerFinding,
    ),
  );
  assert.deepEqual(
    result.issues
      .map(mapArtifactDomainIssueToCheckerFinding)
      .map(({ code }) => code),
    [
      "artifact-schema-section-missing",
      "artifact-schema-section-missing",
      "artifact-canonical-id-duplicate",
    ],
  );
  assert.equal(result.artifacts.length, 2);
  assert.deepEqual(
    parseArtifactModels({ sources: sources.slice(0, 1), schemas: [] }).issues,
    [],
  );
});

/**
 * 本番の三診断変換が未知kindを拒否することを確認する。
 *
 * @responsibility Domainで構造上許可する未知kindを表示境界が正常診断へ丸めないことを確認する。
 * @trace RCM-IT-011
 * @precondition 中立fieldを持つ未知kindを用意する。
 * @stimulus Artifact・Reality・Semanticの本番変換へ渡す。
 * @observation 各変換の固定例外を取得する。
 * @oracle 三変換すべてが未知kindを拒否する。
 * @cleanup N/A: Process内の不変入力だけを使う。
 * @boundary RCM-IT-011=Direct Boundary: 中立Issue→本番診断変換。
 */
test("本番の三診断変換は未知Issueを成功へ丸めない", () => {
  const issue = {
    kind: "future.issue",
    targetIdentity: "fixture",
    location: { path: "item.md" },
    reason: "future",
    details: {},
  };
  for (const [convert, reason] of [
    [
      mapArtifactDomainIssueToCheckerFinding,
      "unknown_artifact_domain_issue:future.issue",
    ],
    [
      mapRealityDomainIssueToCheckerFinding,
      "unknown_reality_domain_issue:future.issue",
    ],
    [
      mapSemanticDomainIssueToDiagnostic,
      "unknown_semantic_domain_issue:future.issue",
    ],
  ] as const)
    assert.throws(() => convert(issue), { message: reason });
});

/**
 * 文書不備とSemantic欠測が公開結果へ届くことを確認する。
 *
 * @responsibility Root APIで実入力を検査し、診断あり1と実行不能2を区別する。
 * @trace RCM-IT-011
 * @precondition 専用Git Rootと欠落参照を持つ合成文書を使う。
 * @stimulus 文書とSemanticの公開APIを表示専用で呼ぶ。
 * @observation 診断JSON・終了値・元文書と生成物の有無を取得する。
 * @oracle 文書不備1、Semantic欠測1、Root不正2を返しSnapshotを書かない。
 * @cleanup 専用RootはwithRepositoryが回収する。
 * @boundary RCM-IT-011=Related 2 Blocks: 公開API→本番検査→実Filesystem。
 */
test("文書不備とSemantic欠測は公開診断・終了値に届く", () => {
  withRepository((root) => {
    const source = "# Sample\n\n[missing](missing.md)\n";
    fs.writeFileSync(path.join(root, "sample.md"), source);
    let output = "";
    let error = "";
    const request = {
      arguments: ["--root", root, "--json", "--summary"],
      cwd: root,
      writeOutput: (value: string) => {
        output += value;
      },
      writeError: (value: string) => {
        error += value;
      },
    };
    assert.equal(runChecker(request).exitCode, 1);
    assert.equal(error, "");
    const report = JSON.parse(output);
    assert.ok(
      report.findings.some(
        (finding: { code: string }) => finding.code === "broken-link",
      ),
    );
    assert.ok(report.metrics.errors > 0);
    output = "";
    assert.equal(
      runSemanticCoverage({
        ...request,
        arguments: [
          "--root",
          root,
          "--architecture",
          "sample=missing-design.md",
        ],
      }).exitCode,
      1,
    );
    assert.equal(output, "");
    assert.ok(
      JSON.parse(error).findings.some(
        (finding: { code: string }) =>
          finding.code === "semantic-source-unobservable",
      ),
    );
    error = "";
    assert.equal(
      runSemanticCoverage({
        ...request,
        arguments: [
          "--root",
          path.join(root, "absent"),
          "--architecture",
          "sample=missing-design.md",
        ],
      }).exitCode,
      2,
    );
    assert.match(error, /repository_root_unverified/u);
    assert.equal(fs.readFileSync(path.join(root, "sample.md"), "utf8"), source);
    assert.equal(
      fs.existsSync(path.join(root, "07_Quality", "Registry")),
      false,
    );
  });
});

/**
 * 実Source欠測がReality観測から公開文書診断へ届くことを確認する。
 *
 * @responsibility 合成Manifestの宣言だけを実測・成功とせず、実観測不能を本番Ruleで保持する。
 * @trace RCM-IT-011
 * @precondition 独自配置に台帳と、Sourceが存在しないManifestを置く。
 * @stimulus Domainの実観測と文書公開APIを呼ぶ。
 * @observation 中立Issue、公開診断全field、終了値、Source不存在を取得する。
 * @oracle 同じ欠測の診断を公開し終了1、Sourceを自動生成しない。
 * @cleanup 専用RootはwithRepositoryが回収する。
 * @boundary RCM-IT-011=Related 2 Blocks: 実観測→Domain Issue→本番Rule→公開API。
 */
test("Realityの実Source欠測は公開診断と終了1へ届く", () => {
  withRepository((root) => {
    fs.rmdirSync(path.join(root, "40_Develop"));
    for (const folder of [
      "06_Architecture/Definitions/ARCH-000001",
      "07_Quality/Definitions",
      "07_Quality/Registry",
      "packages/sample/tests",
    ])
      fs.mkdirSync(path.join(root, folder), { recursive: true });
    const architecturePath =
      "06_Architecture/Definitions/ARCH-000001/sample.md";
    fs.writeFileSync(path.join(root, architecturePath), "# Sample\n");
    const testPath = "packages/sample/tests/test_example.py";
    fs.writeFileSync(path.join(root, testPath), "# A Python test\n");
    const testIds = ["sample:integration:example"];
    const architectureAnchor = `${architecturePath}#sample`;
    fs.writeFileSync(
      path.join(root, "07_Quality/Registry/test-catalog.json"),
      JSON.stringify({
        contract: "crdd/test-catalog",
        contractRevision: 11,
        levels: [
          "unit",
          "integration",
          "system",
          "acceptance",
          "performance",
          "longevity",
        ],
        regressionIsSelection: true,
        resourceIntensiveLevels: ["performance", "longevity"],
        owners: [
          {
            id: "sample",
            root: "packages/sample",
            runner: "pytest",
            coverage: {
              implementation: ["src/**/*.py"],
              tests: ["tests/**/test_?.py", "tests/**/test_example.py"],
              exclude: ["src/ignored.py"],
            },
          },
        ],
        environments: ["local_python"],
        executionProfiles: [],
        sharedRuntimePaths: [],
        integrationBlocks: ["read", "report"].map((id) => ({
          id,
          owner: "sample",
          architectureAnchor,
          responsibilities: [id],
          externalBoundaries: ["filesystem"],
          lifecycleProfile: "read_only_boundary",
          testIds,
          postconditions: ["observed"],
        })),
        integrationCorridors: [
          {
            id: "audit",
            architectureAnchor,
            blockPath: ["read", "report"],
            testIds,
            postconditions: ["observed"],
          },
        ],
        consumerBindings: [],
        tests: [
          {
            id: testIds[0],
            owner: "sample",
            path: testPath,
            level: "integration",
            kind: "contract",
            semanticTags: ["observation"],
            environment: "local_python",
            externalProviderEffect: false,
            humanInput: false,
            mandatoryByDefault: true,
            postconditions: ["observed"],
          },
        ],
      }),
    );
    fs.writeFileSync(
      path.join(root, "packages/sample/symbol.json"),
      JSON.stringify({
        contract: "crdd/reality-symbol-manifest",
        contractRevision: 1,
        subsystem: "sample",
        symbols: [
          {
            symbolId: "sample.entry",
            kind: "file",
            path: "src/missing.py",
            archIds: ["ARCH-000001"],
          },
        ],
      }),
    );
    const verified = getRepository(root);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed")
      throw new Error("fixture_root_unverified");
    const observed = observeRealitySymbolRepository(root);
    const issue = observed.domainIssues.find(
      ({ kind }) => kind === "discovery.symbol.source-unobservable",
    );
    assert.ok(issue);
    const converted = mapRealityDomainIssueToCheckerFinding(issue);
    let output = "";
    let error = "";
    assert.equal(
      runChecker({
        arguments: ["--root", root, "--json", "--summary"],
        cwd: root,
        writeOutput: (value) => {
          output += value;
        },
        writeError: (value) => {
          error += value;
        },
      }).exitCode,
      1,
    );
    assert.equal(error, "");
    const report = JSON.parse(output);
    assert.equal(report.repository_mode, "generic");
    assert.ok(
      report.findings.some(
        (finding: unknown) =>
          JSON.stringify(finding) ===
          JSON.stringify({ severity: "error", ...converted }),
      ),
    );
    assert.equal(
      fs.existsSync(path.join(root, "packages/sample/src/missing.py")),
      false,
    );

    const prefix = "packages/sample/";
    const manifestPath = path.join(root, prefix, "symbol.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const tracked = [
      "src/missing.py",
      "src/group/sub/m.py",
      "src/grouped.py",
      "src/ignored.py",
      "src/not-python.PY",
      "tests/test_example.py",
      "tests/nested/test_a.py",
      "tests/nested/test_d.py",
      "tests/nested/test_ab.py",
      "tests/support/data.py",
    ];
    for (const relative of [...tracked, "src/untracked.py"]) {
      const file = path.join(root, prefix, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "# @crdd ARCH-000001\n");
    }
    manifest.symbols.push({
      symbolId: "sample.group",
      kind: "module",
      path: "src/group",
      archIds: ["ARCH-000001"],
    });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    execFileSync(
      "git",
      [
        "-C",
        root,
        "add",
        "--",
        ...tracked.map((relative) => prefix + relative),
      ],
      { windowsHide: true },
    );
    fs.unlinkSync(path.join(root, prefix, "tests/nested/test_d.py"));
    const stated = observeRealitySymbolRepository(root);
    assert.deepEqual(stated.domainIssues, []);
    assert.deepEqual(stated.manifests[0]?.directoryPaths, ["src/group"]);
    output = "";
    runChecker({
      arguments: ["--root", root, "--json", "--summary"],
      cwd: root,
      writeOutput: (value) => {
        output += value;
      },
      writeError: (value) => {
        error += value;
      },
    });
    const findings: { code: string; path: string }[] =
      JSON.parse(output).findings;
    assert.deepEqual(
      findings
        .filter(
          ({ code }) =>
            code === "reality-implementation-unregistered" ||
            code === "reality-test-unregistered",
        )
        .map(({ path }) => path)
        .sort(),
      [`${prefix}src/grouped.py`, `${prefix}tests/nested/test_a.py`],
    );
    const unobservable: string[] = [];
    inspectRealityRepository(root, ({ code }) => unobservable.push(code));
    assert.deepEqual(unobservable, ["reality-coverage-unobservable"]);
    const catalogPath = path.join(
      root,
      "07_Quality/Registry/test-catalog.json",
    );
    const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    delete catalog.owners[0].coverage;
    fs.writeFileSync(catalogPath, JSON.stringify(catalog));
    const disabled: string[] = [];
    inspectRealityRepository(root, ({ code }) => disabled.push(code));
    assert.deepEqual(disabled, []);
  });
});

test("台帳の不存在だけを実装照合の適用外にする", () => {
  withRepository((root) => {
    const findings: string[] = [];
    const inspect = () =>
      inspectRealityRepository(root, ({ code }) => findings.push(code));
    inspect();
    assert.deepEqual(findings, []);
    fs.writeFileSync(path.join(root, "07_Quality", "Registry"), "");
    inspect();
    assert.deepEqual(findings, ["reality-symbol-test-catalog-unobservable"]);
  });
});

/**
 * 公開Parseとモデル間評価から試験用の観測列を組み立てる。
 * @responsibility Source順・Schema順の局所Issueの後にGraph Issueを連結する。
 * @trace RCM-UT-002
 * @precondition 取得済みの固定SourceとSchemaだけを使う。
 * @stimulus 完成受付と既存の横断評価へ渡す。
 * @observation 部分モデルと全診断。
 * @oracle 呼出し側の既存期待値で件数・順序・内容を照合する。
 * @cleanup N/A: 局所値のみ。
 */
function parseArtifactModels(
  input: Readonly<{
    sources: ReadonlyArray<Parameters<typeof parseArtifact>[0]>;
    schemas?: NonNullable<Parameters<typeof parseArtifact>[1]>["schemas"];
  }>,
) {
  const parsed = input.sources.map((source) =>
    parseArtifact(
      source,
      input.schemas === undefined ? {} : { schemas: input.schemas },
    ),
  );
  const artifacts = parsed.map((outcome) => outcome.result);
  return {
    artifacts,
    issues: [
      ...parsed.flatMap((outcome) => outcome.issues),
      ...inspectDocumentRelations({ kind: "artifact_relations", artifacts }),
    ],
  };
}
