/**
 * 統合Coordinatorの業務操作・単発実行と利用側の公開境界を検証する。
 *
 * @packageDocumentation
 * @responsibility 統合Rootの公開集合と、試験から他Package内部への参照の閉集合を確認する。管理CLIの受付はcrdd-serverの試験が所有する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 統合Coordinator Root
 * @boundary PRL-IT-012=Related 2 Blocks: 利用側→業務公開入口→Coordinator。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as coordinatorApi from "../../src/api.ts";
import * as coordinator from "../../src/index.ts";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

test("統合Rootは業務操作と単発実行の明示公開集合を保持する", () => {
  assert.deepEqual(Object.keys(coordinator).sort(), [
    "PROVIDER_AUTHENTICATION_INPUT_NOTICE",
    "authenticateProvider",
    "classifyDoctorOperationInitializationFailure",
    "closeWorkAttemptAiHistory",
    "createCoordinatorDiagnosticSink",
    "createRepositoryEnvironment",
    "createRepositoryWorkDefinition",
    "deleteRepositoryWorkDefinition",
    "diagnoseEnvironment",
    "endRepositoryWorkObjective",
    "evaluateWorkspaceHead",
    "executeRepositoryWorkDecision",
    "finishDirectInitialization",
    "getAiHistory",
    "getAuthenticationStatus",
    "getRepositoryWorkDefinition",
    "getRepositoryWorkObjectiveDetail",
    "getRepositoryWorkObjectiveProgress",
    "listAiHistory",
    "listRepositoryWorkObjectives",
    "listRepositoryWorkTasks",
    "observeExecutionProcess",
    "pauseRepositoryWorkObjective",
    "prepareRepositoryWorkObjectiveResume",
    "readRecovery",
    "recoverExecution",
    "recoverInterruptedWorkResources",
    "repairDockerRuntime",
    "restartDockerForRecovery",
    "retainRepair",
    "snapshotPlainArray",
    "updateRepositoryWorkDefinition",
  ]);
  assert.equal(
    coordinatorApi.executeRepositoryWorkDecision,
    coordinator.executeRepositoryWorkDecision,
  );
  const metadata = JSON.parse(
    fs.readFileSync(
      path.join(repositoryRoot, "40_Develop/coordinator/package.json"),
      "utf8",
    ),
  );
  assert.deepEqual(metadata.exports, { ".": "./src/index.ts" });
});

/**
 * CoordinatorがServerへ逆依存しないことを確認する。
 *
 * @responsibility 自己迂回と、Serverへの逆依存の再導入を拒否する。
 * @trace PRL-IT-012
 * @precondition Sourceの現在PathがRepository内で固定されている。
 * @stimulus 公開Root、製品Source、起動入口、開発用Script・試験、Package定義を読み取り、逆依存の変異を加える。
 * @observation Module specifierと業務関数名の参照を取得する。
 * @oracle Rootに自己迂回がなく、Serverへの参照がなく、変異を拒否する。
 * @cleanup N/A: Repository Sourceの読取りだけである。
 * @boundary PRL-IT-012=Related 2 Blocks: 利用側→業務公開入口→Coordinator。
 */
test("Coordinatorの公開Rootは自己迂回せずServerを参照しない", () => {
  const packageRoot = path.join(repositoryRoot, "40_Develop/coordinator");
  const root = fs.readFileSync(path.join(packageRoot, "src/index.ts"), "utf8");
  const selfDetour = /\.\.\/\.\.\/coordinator\/src\//u;
  assert.doesNotMatch(root, selfDetour);
  assert.throws(() =>
    assert.doesNotMatch(
      `${root}\nexport { sample } from "../../coordinator/src/task/sample.ts";`,
      selfDetour,
    ),
  );
  const serverReference =
    /(?:["'`](?:@qual-lab\/|(?:\.\.?\/)+)?|40_Develop\/)crdd-server(?:\/|["'`])/u;
  for (const directory of ["src", "tests"]) {
    const sourceRoot = path.join(packageRoot, directory);
    for (const file of fs.readdirSync(sourceRoot, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!/\.[cm]?[jt]sx?$/u.test(file)) continue;
      if (path.join(sourceRoot, file) === import.meta.filename) continue;
      assert.doesNotMatch(
        fs.readFileSync(path.join(sourceRoot, file), "utf8"),
        serverReference,
        file,
      );
    }
  }
  for (const file of ["package.json", "package-lock.json"]) {
    assert.doesNotMatch(
      fs.readFileSync(path.join(packageRoot, file), "utf8"),
      serverReference,
      file,
    );
  }
  for (const reference of [
    'import("../../crdd-server/src/service/workspace.ts")',
    'import type { ServerViewResponse } from "@qual-lab/crdd-server"',
    'import "@qual-lab/crdd-server/cli"',
    'import type { Target } from "@qual-lab/crdd-server/api"',
    '"@qual-lab/crdd-server": "file:../crdd-server"',
    '"40_Develop/crdd-server/src/service/configuration.ts"',
  ]) {
    assert.match(reference, serverReference);
  }
});

/**
 * 実環境の手動検証器だけに許す下流内部参照の閉集合。
 * 実Docker・実AIを使う手動検証器とその直接の試験は、EM・Coordinator Host・DI内部を同時に使うため、
 * 公開入口だけで組み立てられない（変更計画 domain-model-three-package-plan.md の判断）。
 */
const REAL_ENVIRONMENT_VERIFIER_FILES = Object.freeze([
  "tests/integration/provider-real-cli.contract.test.ts",
  "tests/support/probe-verification.ts",
  "tests/system/manual/verify-provider-real.ts",
  "tests/system/manual/verify-simulated-provider-failures.ts",
]);

/**
 * 参照位置に置かれた他Packageのsrc・tests・scripts Pathを検出する正規表現を作る。
 * import宣言・export from・動的import・関数呼出しの引数だけを参照位置とし、配列要素・
 * プロパティ値・比較値の文字列データ（スキャナ入力の反例）は数えない。
 */
function crossPackageReferencePattern(packages: readonly string[]): RegExp {
  const quote = "[\"'\\u0060]";
  const position =
    "(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\bimport\\s+|[\\w$\\])]\\s*\\(\\s*(?:[^()\"'\\u0060]*,\\s*)?)";
  return new RegExp(
    `${position}${quote}(?:(?:\\.\\./)+|40_Develop/)(?:${packages.join("|")})/(?:src|tests|scripts)/`,
    "u",
  );
}

/**
 * Coordinatorの試験・Scriptが他Packageの内部へ接続するFileを閉集合へ照合する。
 *
 * @responsibility 下流の公開入口以外への参照を、実環境の手動検証器4Fileだけに限る。
 * @trace PRL-IT-012
 * @precondition 40_Develop配下のPackage一覧と、Coordinatorのtests・scriptsを読取り可能である。
 * @stimulus tests・scriptsを再帰列挙し、参照位置の他Package src・tests・scripts Pathを検出する。変異と文字列データも与える。
 * @observation 参照を持つFileの相対Path集合を取得する。
 * @oracle 集合が宣言済み4Fileと完全一致し、変異の参照を検出し、文字列データを数えない。
 * @cleanup N/A: Repository Sourceの読取りだけである。
 * @boundary PRL-IT-012=Related 2 Blocks: 利用側→業務公開入口→Coordinator。
 */
test("Coordinatorの試験が他Packageの内部を参照するのは実環境の手動検証器4Fileだけである", () => {
  const developRoot = path.join(repositoryRoot, "40_Develop");
  const packageRoot = path.join(developRoot, "coordinator");
  const packages = fs
    .readdirSync(developRoot, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name !== "coordinator" &&
        fs.existsSync(path.join(developRoot, entry.name, "package.json")),
    )
    .map((entry) => entry.name);
  assert.ok(packages.includes("docker-isolation"));
  const pattern = crossPackageReferencePattern(packages);
  const referencing: string[] = [];
  for (const directory of ["tests"]) {
    const sourceRoot = path.join(packageRoot, directory);
    if (!fs.existsSync(sourceRoot)) continue;
    for (const file of fs.readdirSync(sourceRoot, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!/\.[cm]?[jt]sx?$/u.test(file)) continue;
      // 本File自身は検出の反例を文字列として持つため走査しない。
      if (path.join(sourceRoot, file) === import.meta.filename) continue;
      if (pattern.test(fs.readFileSync(path.join(sourceRoot, file), "utf8")))
        referencing.push(`${directory}/${file.replaceAll("\\", "/")}`);
    }
  }
  assert.deepEqual(referencing.sort(), [...REAL_ENVIRONMENT_VERIFIER_FILES]);
  for (const reference of [
    'import { x } from "../../../docker-isolation/src/cleanup/container.ts";',
    'await import("../../../../executor/tests/support/task-trial.ts")',
    'mock.module("../../../ai-adapter/src/provider/advice-result.ts", {})',
    'url("../../../docker-isolation/tests/support/isolation.ts")',
    'new URL("../../../executor/src/index.ts", import.meta.url)',
    'fs.readFileSync(path.join(root, "40_Develop/execution-model/src/index.ts"))',
  ])
    assert.match(reference, pattern, reference);
  for (const data of [
    '{ specifier: "../../../execution-model/src/index.ts", typeOnly: true }',
    'resolved === "40_Develop/execution-model/src/index.ts"',
    '["../../executor/tests/support/task-trial.ts"]',
    "// docker-isolation/tests/unit/capabilities.contract.test.ts で検証する。",
    'import("../../coordinator/src/task/sample.ts")',
    'import "@qual-lab/crdd-executor";',
  ])
    assert.doesNotMatch(data, pattern, data);
});

/**
 * 現行Sourceの検証対応登録を実File集合へ照合する。
 * @responsibility 未登録・消失したSource Pathを検出する。
 * @trace PRL-IT-012
 * @precondition 現在のSourceとSymbol Manifestを読取り可能である。
 * @stimulus Sourceを再帰列挙しManifestのsrc集合と比較する。
 * @observation 両集合の実Pathを重複除去・整列した値。
 * @oracle 件数だけでなくPath集合が完全一致する。
 * @cleanup N/A: Filesystemへの書込みを行わない。
 * @boundary PRL-IT-012=Direct Boundary: Source実体→検証対応登録
 */
test("Coordinator SourceのSymbol登録は実File集合と一致する", () => {
  const moduleRoot = path.join(repositoryRoot, "40_Develop/coordinator");
  const sourcePaths = fs
    .readdirSync(path.join(moduleRoot, "src"), { recursive: true })
    .map((entry) => `src/${String(entry).replaceAll("\\", "/")}`)
    .filter((name) => name.endsWith(".ts"));
  const manifest = JSON.parse(
    fs.readFileSync(path.join(moduleRoot, "symbol.json"), "utf8"),
  ) as { symbols: readonly { path: string }[] };
  assert.deepEqual(
    [
      ...new Set(
        manifest.symbols
          .map((item) => item.path)
          .filter((name) => name.startsWith("src/")),
      ),
    ].sort(),
    sourcePaths.sort(),
  );
});
