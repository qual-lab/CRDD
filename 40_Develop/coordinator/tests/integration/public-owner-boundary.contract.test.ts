/**
 * 統合Coordinatorの業務操作・単発実行と利用側の公開境界を検証する。
 *
 * @packageDocumentation
 * @responsibility 統合Rootの公開集合、旧入口不存在とCLIの受付を確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 統合Coordinator RootとCLI配布入口
 * @boundary PRL-IT-012=Related 2 Blocks: 利用側→業務公開入口→Coordinator。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  readRepositoryAiSelection,
  saveRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import {
  createLocalPrincipalId,
  isPrincipalId,
} from "@qual-lab/crdd-execution-model";
import { sourceDeclaration } from "../../../execution-model/tests/support/source-declaration.ts";
import * as coordinatorApi from "../../src/api.ts";
import * as coordinator from "../../src/index.ts";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/**
 * bin・Package export・配布入口に同じ入力検査を適用する。
 * @responsibility 三つの入口で不正引数と未知コマンドを同じ理由で拒否することを確認する。
 * @trace PRL-IT-012
 * @precondition 合成の不正引数とredirectされた標準入出力だけを使う。
 * @stimulus 三公開入口へTaskの不正引数と未知コマンドを渡す。
 * @observation 終了値と、標準出力を伴わない固定拒否理由。
 * @oracle すべての入口が同じ理由で実行前に拒否する。
 * @cleanup 子Process終了を待つ。保存・認証・外部AI・Dockerなし。
 * @boundary 実NodeのPackage解決と公開CLI受付。
 */
test("三つの公開CLI入口はTaskの不正引数と未知コマンドを同じ理由で拒否する", () => {
  const packageRoot = path.join(repositoryRoot, "40_Develop/coordinator");
  const bin = path.join(packageRoot, "bin/coordinator.ts");
  const template = path.join(
    repositoryRoot,
    "template/tools/crdd-coordinator.ts",
  );
  for (const entry of ["bin", "template", "package"] as const) {
    for (const [args, reason] of [
      [
        ["run", "task", "--invalid", "--json"],
        "coordinator_launch_arguments_invalid",
      ],
      [["unsupported", "--json"], "coordinator_launch_mode_invalid"],
    ] as const) {
      const invocation =
        entry === "package"
          ? [
              "--input-type=module",
              "-e",
              `process.argv=[process.execPath,${JSON.stringify(bin)},...${JSON.stringify(args)}];await import("@qual-lab/crdd-coordinator/cli");`,
            ]
          : [entry === "bin" ? bin : template, ...args];
      const result = spawnSync(process.execPath, invocation, {
        cwd: packageRoot,
        input: "",
        encoding: "utf8",
        timeout: 15_000,
        windowsHide: true,
      });
      assert.equal(result.error, undefined);
      assert.equal(
        result.status,
        64,
        `${entry}/${args.join(" ")}: ${result.stderr}`,
      );
      assert.equal(result.stdout, "");
      assert.ok(result.stderr.includes(reason), result.stderr);
    }
  }
});

/**
 * 認証CLIの解除不明でも一次結果を保持する。
 * @responsibility throwと非releasedを同じ副次失敗へ閉じ、元回復参照を消さない。
 * @trace PRL-IT-012
 * @precondition 実CLI操作宣言と既存API・取消bindingの有限代役。
 * @stimulus 回復必要結果の後、解除をthrow又は非releasedにする。
 * @observation stdoutの一件JSON、元field、終了値と下位一回呼出し。
 * @oracle 一次reason・exact ID・下位cleanupを保持しexit2、自動再送0。
 * @cleanup 子Process終了。実AI・認証・Docker・保存なし。
 * @boundary PRL-IT-012=Related 2 Blocks: CLI→正式API→CLI解除。
 */
test("認証は解除throwと非releasedでも一次結果と回復参照を保持する", () => {
  const source = fs.readFileSync(
    path.join(repositoryRoot, "40_Develop/coordinator/src/cli/command.ts"),
    "utf8",
  );
  const declarations = ["UsageError", "runAuthenticationCommand"]
    .map((name) => sourceDeclaration(source, name))
    .join("\n");
  for (const failure of ["throw", "not_released"]) {
    const api = pathToFileURL(
      path.join(repositoryRoot, "40_Develop/coordinator/src/api.ts"),
    ).href;
    const script = `let calls=0;
   const actual=await import(${JSON.stringify(api)});
   const result={status:"blocked",reason:"primary_fixture_failure",recoveryId:"same-exact-fixture-id",cleanupConfirmed:false,manualRecoveryRequired:true,recoveryIds:["same-exact-fixture-id"],effectState:"unknown"};
   /**
    * 固定の一次結果を返して公開API呼出し数を数える。
    * @responsibility CLI解除故障とは独立した元結果を供給する。
    * @trace PRL-IT-012
    * @precondition 合成の固定結果だけを使用する。
    * @stimulus 実CLIから正式APIを一度呼ぶ。
    * @observation 呼出し数と返却された元結果を得る。
    * @oracle 副次失敗でも元reasonと回復参照を保持する。
    * @cleanup N/A: 子Process内のメモリ値のみ。
    * @boundary PRL-IT-012=Related 2 Blocks: CLIとAPI代役。
    */
   const operation=async()=>{calls++;return result;};
   const {isSupportedNodeRuntime,PROVIDER_AUTHENTICATION_INPUT_NOTICE}=actual;
   const getAuthenticationStatus=operation,authenticateProvider=()=>{throw Error("unexpected_login");};
   const bindTaskCliCancellationSignals=()=>({status:"bound",unbind:()=>{if(${JSON.stringify(failure)}==="throw")throw Error("PRIVATE_DETAIL");return {status:"unknown"};}});
   ${declarations}
   await runAuthenticationCommand(["status","codex","--json"]);
   if(calls!==1)throw Error("incorrect_call_count");`;
    const child = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--disable-warning=ExperimentalWarning",
        "--input-type=module",
        "-e",
        script,
      ],
      {
        cwd: repositoryRoot,
        encoding: "utf8",
        windowsHide: true,
        timeout: 15000,
      },
    );
    assert.equal(child.status, 2, child.stderr);
    const result = JSON.parse(child.stdout);
    assert.equal(result.reason, "primary_fixture_failure");
    assert.equal(result.recoveryId, "same-exact-fixture-id");
    assert.deepEqual(result.recoveryIds, ["same-exact-fixture-id"]);
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(result.effectState, "unknown");
    assert.equal(result.cliCleanupConfirmed, false);
    assert.ok(result.cliReason);
    assert.equal(child.stdout.trim().split("\n").length, 1);
    assert.doesNotMatch(child.stdout + child.stderr, /PRIVATE_DETAIL/);
  }
});

/**
 * Task引数の拒否を廃止したParserでなく本番受付から確認する。
 * @responsibility 不正引数ではstdin読取り・Task開始前に終了することを確認する。
 * @trace PRL-IT-012
 * @precondition 実CLI関数と空の標準入力。
 * @stimulus 省略、重複、旧形式と順序違いを渡す。
 * @observation 終了値と一件の固定JSON。
 * @oracle exit64、task_arguments_invalid。stdinが空でも入力解析へ進まない。
 * @cleanup 子Processの終了を待つ。Filesystem生成なし。
 * @boundary 実CLI受付。Docker・認証・外部AIは使わない。
 */
test("Taskの不正引数は本番入口で標準入力を読む前に拒否する", () => {
  const commandUrl = pathToFileURL(
    path.join(repositoryRoot, "40_Develop/coordinator/src/cli/command.ts"),
  ).href;
  for (const args of [
    [],
    ["--json"],
    ["--request-stdin"],
    ["--request-stdin", "--request-stdin"],
    ["--request", "synthetic"],
    ["--json", "--request-stdin"],
  ]) {
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const {runTaskCommand}=await import(${JSON.stringify(commandUrl)}); await runTaskCommand(${JSON.stringify(args)});`,
      ],
      { cwd: repositoryRoot, input: "", encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 64, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      command: "task",
      status: "blocked",
      reason: "task_arguments_invalid",
    });
  }
});

/**
 * 移管したReaderの上限・UTF-8・重複JSON拒否を実stdinで確認する。
 * @responsibility 128KiB境界と不正入力の同じ拒否理由を維持する。
 * @trace PRL-IT-012
 * @precondition 単独Readerを子Processで読み込み、合成内容だけを渡す。
 * @stimulus 上限一致、上限超過、不正UTF-8、重複keyを渡す。
 * @observation 固定結果と子Process終了。
 * @oracle 上限一致はok、他は既存の入力失敗理由。
 * @cleanup 子Process終了。保存物なし。
 * @boundary OS標準入力とReader。AI・Docker・認証なし。
 */
test("移管したTask Readerは128KiBと厳格な入力拒否を維持する", () => {
  const readerUrl = pathToFileURL(
    path.join(repositoryRoot, "40_Develop/coordinator/src/cli/command.ts"),
  ).href;
  const exact = JSON.stringify({ value: "x".repeat(128 * 1024 - 12) });
  assert.equal(Buffer.byteLength(exact), 128 * 1024);
  for (const [input, expected] of [
    [exact, "ok"],
    [`${exact} `, "task_request_too_large"],
    [Buffer.from([255]), "task_request_invalid_utf8"],
    ['{"value":1,"value":2}', "task_request_invalid_json"],
  ] as const) {
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const {readBoundedTaskRequestFromStdin}=await import(${JSON.stringify(readerUrl)});try {readBoundedTaskRequestFromStdin();process.stdout.write("ok")}catch(error){process.stdout.write(error.message)}`,
      ],
      { cwd: repositoryRoot, input, encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, expected);
  }
});

test("統合Rootは業務操作と単発実行の明示公開集合を保持する", () => {
  assert.deepEqual(Object.keys(coordinator).sort(), [
    "authenticateProvider",
    "containsRecognizedSecretMaterial",
    "containsRecognizedSecretText",
    "continueWorkspaceObjective",
    "coordinateWorkspaceObjective",
    "createRepositoryWorkDefinition",
    "deleteRepositoryWorkDefinition",
    "deriveCoordinatorRepositoryBindingId",
    "diagnoseEnvironment",
    "executeRepositoryWorkDecision",
    "getAuthenticationStatus",
    "getCapabilities",
    "getRepositoryWorkDefinition",
    "getRepositoryWorkObjectiveDetail",
    "observeExecutionProcess",
    "parseExecutionActivityObservation",
    "queryActivity",
    "readRecovery",
    "readRepositoryNetworkHosts",
    "recoverExecution",
    "repairDockerRuntime",
    "resolveExecutionStorageDirectory",
    "resolveRepositoryExecutionDataPaths",
    "restartDockerForRecovery",
    "retainRepair",
    "snapshotPlainArray",
    "snapshotPlainRecord",
    "startWorkspaceWorkAttempt",
    "updateRepositoryWorkDefinition",
    "validIdentity",
  ]);
  for (const retired of ["openTaskSession"]) {
    assert.equal(Object.hasOwn(coordinatorApi, retired), false, retired);
  }
  assert.equal(
    coordinatorApi.executeRepositoryWorkDecision,
    coordinator.executeRepositoryWorkDecision,
  );
  assert.equal(Object.hasOwn(coordinator, "readRepositoryAiSelection"), false);
  assert.equal(Object.hasOwn(coordinator, "saveRepositoryAiSelection"), false);
  assert.equal(typeof readRepositoryAiSelection, "function");
  assert.equal(typeof saveRepositoryAiSelection, "function");
  for (const value of [
    coordinator.coordinateWorkspaceObjective,
    coordinator.executeRepositoryWorkDecision,
  ])
    assert.equal(typeof value, "function");
  for (const entry of [
    "src/index.ts",
    "package.json",
    "tsconfig.json",
    "symbol.json",
  ]) {
    assert.equal(
      fs.existsSync(
        path.join(repositoryRoot, "40_Develop/orchestrator", entry),
      ),
      false,
    );
  }
  const metadata = JSON.parse(
    fs.readFileSync(
      path.join(repositoryRoot, "40_Develop/coordinator/package.json"),
      "utf8",
    ),
  );
  assert.equal(metadata.exports["."], "./src/index.ts");
  assert.equal(metadata.exports["./application"], undefined);
});

/**
 * 直接利用側が統合Coordinatorの公開Rootへ接続することを確認する。
 *
 * @responsibility 旧Package・自己迂回と、Serverへの逆依存の再導入を拒否する。
 * @trace PRL-IT-012
 * @precondition Sourceの現在PathがRepository内で固定されている。
 * @stimulus 公開Root、製品Source、起動入口、開発用Script・試験、Package定義を読み取り、逆依存の変異を加える。
 * @observation Module specifierと業務関数名の参照を取得する。
 * @oracle Rootに旧Package参照・自己迂回がなく、変異を拒否する。
 * @cleanup N/A: Repository Sourceの読取りだけである。
 * @boundary PRL-IT-012=Related 2 Blocks: 利用側→業務公開入口→Coordinator。
 */
test("Coordinatorの公開Rootは旧Packageと自己迂回を参照しない", () => {
  const packageRoot = path.join(repositoryRoot, "40_Develop/coordinator");
  const root = fs.readFileSync(path.join(packageRoot, "src/index.ts"), "utf8");
  assert.doesNotMatch(root, /orchestrator\/src/);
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
  for (const directory of ["src", "bin", "scripts", "tests"]) {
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
    'import type { ViewResponse } from "@qual-lab/crdd-server"',
    'import "@qual-lab/crdd-server/cli"',
    'import type { Target } from "@qual-lab/crdd-server/api"',
    '"@qual-lab/crdd-server": "file:../crdd-server"',
    '"40_Develop/crdd-server/src/service/configuration.ts"',
  ]) {
    assert.match(reference, serverReference);
  }
});

/**
 * 配布CLIから配送した業務入力が既存の不正入力境界で停止することを確認する。
 *
 * @responsibility 入口移管で標準入力の上限・UTF-8・JSONと終了コードが変わらないことを検査する。
 * @trace PRL-IT-012
 * @precondition 未署名Sourceを使い、実行要求として成立しない入力だけを渡す。
 * @stimulus Taskの不正JSON、不正UTF-8、128KiB超過と未対応Nodeを別子Processで確認する。
 * @observation 終了コードと安全な公開reasonを取得する。
 * @oracle Task本文の拒否は終了2と固定理由、未対応Nodeは配送前の終了64となり、Provider実行へ進まない。
 * @cleanup 同期子Processは終了まで待ち、保存やDocker操作を発行しない。
 * @boundary PRL-IT-012=Related 2 Blocks: 配布CLI→業務CLI→共通入力Reader。
 */
test("配布CLIの上位配送は入力拒否契約を保持する", () => {
  const launcher = path.join(
    repositoryRoot,
    "template/tools/crdd-coordinator.ts",
  );
  const taskArguments = [
    "run",
    "task",
    "--request-stdin",
    "--json",
    "--principal-id",
    "local.email.fixture@example.invalid",
  ];
  for (const [input, reason] of [
    ["{", "task_request_invalid_json"],
    ['{"requestId":"one","requestId":"two"}', "task_request_invalid_json"],
    [Buffer.from([255]), "task_request_invalid_utf8"],
    ["x".repeat(128 * 1024 + 1), "task_request_too_large"],
    ["{}", "task_workspace_request_required"],
  ] as const) {
    const result = spawnSync(process.execPath, [launcher, ...taskArguments], {
      input,
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout.trim().split("\n").length, 1);
    assert.equal(JSON.parse(result.stdout).reason, reason);
  }
  // Node拒否は表示形式にかかわらず操作前に停止する。
  for (const args of [["capabilities", "--json"], taskArguments]) {
    const script = `Object.defineProperty(process.versions,"node",{value:"24.11.0"});process.argv=[process.execPath,${JSON.stringify(launcher)},...${JSON.stringify(args)}];await import(${JSON.stringify(pathToFileURL(launcher).href)});`;
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    assert.equal(result.status, 64, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /coordinator_node_version_unsupported/u);
  }
});
test("ローカル要求主体は可読なメールを保持し、予約prefixから旧形式へfallbackしない", () => {
  assert.equal(
    createLocalPrincipalId("Alice+dev@Example.invalid"),
    "local.email.Alice+dev@Example.invalid",
  );
  for (const value of [
    "",
    "bad",
    "x@@y",
    "x@y\n",
    "x y@z",
    " x@y",
    `${"a".repeat(255)}@x`,
  ])
    assert.equal(createLocalPrincipalId(value), null);
  assert.equal(isPrincipalId("local.email.invalid"), false);
  assert.equal(isPrincipalId("local.email.a@b"), true);
  assert.equal(isPrincipalId("operator-a"), true);
  assert.equal(isPrincipalId("e909d4c0-3fbb-42c5-8877-e35f9f73f617"), true);
  assert.equal(isPrincipalId("a@b"), false);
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

/**
 * 統合CLIの単一Ownerと実行側への依存方向を固定する。
 * @responsibility 旧Pathの中継と実行側からのCLI逆参照を検出する。
 * @trace PRL-IT-012
 * @precondition 現Sourceを読取り可能である。
 * @stimulus CLI集合・診断・回復・同意の接続を読む。
 * @observation File名集合と本番import・関数所在。
 * @oracle 引数受付・単発実行の接続だけを持ち、診断・状態Readerの実処理をCLIが所有しない。
 * @cleanup N/A: Source読取りのみ。
 * @boundary PRL-IT-012=Direct Boundary: Source責務配置と依存方向。
 */
test("CLIは受付・表示と取消に閉じ実Ownerから逆参照されない", () => {
  const root = path.join(repositoryRoot, "40_Develop/coordinator/src");
  assert.deepEqual(fs.readdirSync(path.join(root, "cli")).sort(), [
    "command.ts",
    "task.ts",
  ]);
  /**
   * 検査対象Source本文を読取り専用で取得する。
   * @responsibility 責務配置のassertionへ同じ基準Rootの本文を渡す。
   * @trace PRL-IT-012
   * @precondition nameはCaseに固定したPackage内相対名である。
   * @stimulus 対象FileをUTF-8で読む。
   * @observation Source本文。
   * @oracle 呼出し元のimport・関数所在assertionで判定する。
   * @cleanup N/A: Fileを変更しない。
   * @boundary PRL-IT-012=Direct Boundary: 公開CLIと実行実装の責務境界。
   */
  const read = (name: string) => fs.readFileSync(path.join(root, name), "utf8");
  assert.doesNotMatch(
    read("lifecycle/environment.ts"),
    /from ["']\.\.\/cli\//u,
  );
  for (const file of ["cli/command.ts", "cli/task.ts"])
    assert.doesNotMatch(
      read(file),
      /storage\/settlement-store|function currentRecoveryOperationRoot/u,
      file,
    );
  const command = read("cli/command.ts");
  assert.match(command, /from "\.\.\/api\.ts"/u);
  const technicalImports = [
    ...command.matchAll(
      /from "((?:\.\.\/)(?:execution|lifecycle|storage|state|objective)\/[^"]+)"/gu,
    ),
  ].map((match) => match[1]);
  assert.deepEqual(technicalImports.sort(), [
    "../lifecycle/environment.ts",
    "../lifecycle/validation.ts",
  ]);
  assert.match(
    command,
    /import \{\s*classifyDoctorOperationInitializationFailure\s*\} from "\.\.\/lifecycle\/environment\.ts";/u,
  );
  assert.equal(
    fs.existsSync(path.join(root, "decision/external-send-grant.ts")),
    false,
  );
  assert.match(
    read("cli/command.ts"),
    /classifyDoctorOperationInitializationFailure/u,
  );
});
