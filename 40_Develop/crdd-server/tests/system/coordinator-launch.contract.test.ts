/**
 * crdd-serverへ移したCoordinatorの管理CLIの起動を検証する。
 * @packageDocumentation
 * @responsibility 管理サブコマンドの文法・端末条件・入力搬送・失敗表示を実Processで確認する。
 * @trace PRL-ST-001
 * @level ST
 * @scope coordinator、cli、crdd-server
 * @boundary PRL-ST-001=System: crdd-serverの公開入口とCoordinatorの正式API。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as coordinatorRoot from "@qual-lab/crdd-coordinator";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { resolveCoordinatorLaunch } from "../../src/cli/admin.ts";

const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const root = path.resolve(packageRoot, "../..");
const launcher = path.join(packageRoot, "bin/crdd-server.ts");
// 管理CLIが読み込むCoordinatorの公開入口。代役はこの解決先へ差し替える。
const coordinatorApi = import.meta.resolve("@qual-lab/crdd-coordinator");
const terminal = {
  nodeVersion: "24.19.0",
  stdinIsTty: true,
  stdoutIsTty: true,
  stdoutWritable: true,
};

/**
 * 統合CLIは通常importだけでは受付又は実行を開始しない。
 * @responsibility 正式APIを事前読込みした境界からCLI自身の副作用を観測する。
 * @trace PRL-ST-001
 * @precondition 実Node子Process、実CLI File、正式APIだけの呼出し拒否代役。
 * @stimulus CLIを通常のFile URLから一回importする。
 * @observation stdin読取り・Signal登録・出力・API呼出し件数。
 * @oracle 全件数0、例外なし、子Process正常終了。下位APIの初期化全体の証明へ拡大しない。
 * @cleanup 全観測を復元し、子Processのcloseを確認する。Fileを作らない。
 * @boundary PRL-ST-001=System: 実CLI ModuleのimportとProcess境界。
 */
test("統合CLIの通常importはstdin・Signal・出力・実行要求を発行しない", () => {
  const api = coordinatorApi;
  const command = pathToFileURL(
    path.join(packageRoot, "src/cli/admin.ts"),
  ).href;
  const script = `import fs from "node:fs";import {mock} from "node:test";
const actual=await import(${JSON.stringify(api)});
const counts={stdin:0,signals:0,output:0,api:0};
const replacements=Object.fromEntries(Object.entries(actual).map(([name,value])=>[name,typeof value==="function"?()=>{counts.api++;throw Error("unexpected_api_call");}:value]));
const module=mock.module(${JSON.stringify(api)},{namedExports:replacements});
const restore=[];const stdout=process.stdout.write;
const watch=(object,key,check)=>{const original=object[key];object[key]=function(...args){if(check(...args))throw Error("unexpected_import_effect");return Reflect.apply(original,this,args);};restore.push(()=>object[key]=original);};
watch(fs,"readFileSync",(fd)=>{if(fd===0){counts.stdin++;return true;}return false;});
for(const key of ["on","once","addListener"])watch(process,key,(signal)=>{if(signal==="SIGINT"||signal==="SIGTERM"){counts.signals++;return true;}return false;});
for(const key of ["read","setEncoding"])watch(process.stdin,key,()=>{counts.stdin++;return true;});
for(const stream of [process.stdout,process.stderr])watch(stream,"write",()=>{counts.output++;return true;});
let failure=null;try{await import(${JSON.stringify(`${command}?passive-import`)});}catch(error){failure=error instanceof Error?error.message:"unknown";}finally{for(const cleanup of restore.reverse())cleanup();module.restore();}
stdout.call(process.stdout,JSON.stringify({counts,failure}));if(failure)process.exitCode=1;`;
  const child = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
      env: { ...process.env, NODE_NO_WARNINGS: "1" },
    },
  );
  assert.equal(child.status, 0, child.stderr || child.stdout);
  assert.deepEqual(JSON.parse(child.stdout), {
    counts: { stdin: 0, signals: 0, output: 0, api: 0 },
    failure: null,
  });
});

/**
 * 直接起動判定は全値初期化後に一度だけ受付する。
 * @responsibility import経由のbinだけでは検出できない初期化前参照を反証する。
 * @trace PRL-ST-001
 * @precondition 実CLI File、直接起動相当argv、実行APIの拒否代役。
 * @stimulus 不正doctor引数を直接起動判定へ渡す。
 * @observation 一件の拒否JSON、終了64、実行API呼出し0。
 * @oracle 定数とUsageErrorが初期化済みで、一回拒否して追加実行しない。
 * @cleanup 子Process正常終了。実AI・Docker・File作成なし。
 * @boundary PRL-ST-001=System: CLI直接起動と値初期化。
 */
test("CLI直接起動は全値初期化後に一度だけ拒否して実行APIを呼ばない", () => {
  const api = coordinatorApi;
  const file = launcher;
  const command = pathToFileURL(file).href;
  const script = `import {mock} from "node:test";import assert from "node:assert/strict";
const actual=await import(${JSON.stringify(api)});let calls=0;
// 入力の複製と失敗分類は実行APIではない（管理CLIは公開入口から読む）。
const pureHelpers=new Set(["snapshotPlainArray","classifyDoctorOperationInitializationFailure"]);
mock.module(${JSON.stringify(api)},{namedExports:Object.fromEntries(Object.entries(actual).map(([name,value])=>[name,typeof value==="function"&&!pureHelpers.has(name)?()=>{calls++;throw Error("unexpected_execution_api");}:value]))});
process.argv=[process.execPath,${JSON.stringify(file)},"doctor","--not-a-command","--json"];
await import(${JSON.stringify(command)});assert.equal(calls,0);`;
  const child = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
      env: { ...process.env, NODE_NO_WARNINGS: "1" },
    },
  );
  assert.equal(child.status, 64, child.stderr || child.stdout);
  assert.equal(child.stderr, "");
  assert.equal(
    child.stdout,
    '{"status":"blocked","reason":"doctor_arguments_invalid"}\n',
  );
});

/**
 * 新文法は対象と操作を一意に解決し機械出力条件を維持する。
 * @responsibility 公開CLIの受付保証を検証する。
 * @trace PRL-ST-001
 * @precondition 合成入力・有限代役だけを使用する。
 * @stimulus 正常・拒否・失敗の対象入力を渡す。
 * @observation 出力、終了値、配送値と呼出し回数。
 * @oracle 本文の期待値と一致し秘密値を公開しない。
 * @cleanup 子Process終了。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("新文法は対象と操作を一意に解決し機械出力条件を維持する", () => {
  const diagnostic = ["doctor", "--json"];
  assert.deepEqual(
    resolveCoordinatorLaunch(diagnostic, { ...terminal, stdoutIsTty: false }),
    { status: "ready", forwardedArgs: diagnostic },
  );
  // 管理サブコマンドの閉じた集合にない対象は、引数の形にかかわらず配送しない。
  for (const args of [
    ["unregistered-fixture"],
    ["unregistered-fixture", "--request-stdin", "--json"],
  ])
    assert.equal(resolveCoordinatorLaunch(args, terminal).status, "blocked");
});

/**
 * Node版・制御文字・出力不能をEffect前に拒否する。
 * @responsibility 公開CLIの受付保証を検証する。
 * @trace PRL-ST-001
 * @precondition 合成入力・有限代役だけを使用する。
 * @stimulus 正常・拒否・失敗の対象入力を渡す。
 * @observation 出力、終了値、配送値と呼出し回数。
 * @oracle 本文の期待値と一致し秘密値を公開しない。
 * @cleanup 子Process終了。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("Node版・制御文字・出力不能をEffect前に拒否する", () => {
  assert.equal(
    resolveCoordinatorLaunch(["help"], { ...terminal, nodeVersion: "22.0.0" })
      .status,
    "blocked",
  );
  assert.equal(
    resolveCoordinatorLaunch(["help", "a\0b"], terminal).status,
    "blocked",
  );
  assert.equal(
    resolveCoordinatorLaunch(["help"], { ...terminal, stdoutWritable: false })
      .status,
    "blocked",
  );
  assert.equal(
    resolveCoordinatorLaunch(["auth", "login", "codex"], {
      ...terminal,
      stdinIsTty: false,
    }).status,
    "blocked",
  );
});

/**
 * 公開helpと能力一覧は新文法だけを案内する。
 * @responsibility 公開CLIの受付保証を検証する。
 * @trace PRL-ST-001
 * @precondition 合成入力・有限代役だけを使用する。
 * @stimulus 正常・拒否・失敗の対象入力を渡す。
 * @observation 出力、終了値、配送値と呼出し回数。
 * @oracle 本文の期待値と一致し秘密値を公開しない。
 * @cleanup 子Process終了。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("公開helpと能力一覧は新文法だけを案内する", () => {
  // 引数なし・--help・-hはServerの起動案内であり、管理操作の一覧は help だけが返す。
  for (const args of [["help"]]) {
    const child = spawnSync(process.execPath, [launcher, ...args], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    });
    assert.equal(child.status, 0, child.stderr);
    assert.match(child.stdout, /crdd-server doctor/);
  }
  const child = spawnSync(
    process.execPath,
    [launcher, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true, timeout: 15000 },
  );
  assert.equal(child.status, 0, child.stderr);
  const value = JSON.parse(child.stdout);
  assert.deepEqual(Object.keys(value).sort(), [
    "commands",
    "executionAuthorityIssued",
    "operations",
    "profile",
  ]);
  assert.equal(value.executionAuthorityIssued, false);
  assert.equal(value.operations.includes("readRepositoryAiSelection"), false);
  assert.equal(value.operations.includes("saveRepositoryAiSelection"), false);
  for (const operation of value.operations)
    assert.equal(
      typeof (coordinatorRoot as Record<string, unknown>)[operation],
      "function",
    );
  assert.ok(
    value.commands.some(
      (c: { invocation: string }) =>
        c.invocation === "recovery resume <id> [--restart-docker] [--json]",
    ),
  );
});

/**
 * 認証CLIは不正Provider・余剰引数・非TTYログインを拒否する。
 * @responsibility 公開CLIの受付保証を検証する。
 * @trace PRL-ST-001
 * @precondition 合成入力・有限代役だけを使用する。
 * @stimulus 正常・拒否・失敗の対象入力を渡す。
 * @observation 出力、終了値、配送値と呼出し回数。
 * @oracle 本文の期待値と一致し秘密値を公開しない。
 * @cleanup 子Process終了。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("認証CLIは不正Provider・余剰引数・非TTYログインを拒否する", () => {
  for (const args of [
    ["auth", "status", "other"],
    ["auth", "status", "codex", "--secret=fixture"],
    ["auth", "login", "codex"],
    ["auth", "login", "claude", "--json"],
    ["auth", "unregistered-fixture", "codex"],
  ]) {
    const child = spawnSync(process.execPath, [launcher, ...args], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    });
    assert.equal(child.status, 64, child.stderr);
    assert.doesNotMatch(child.stdout + child.stderr, /fixture|at file:/);
  }
});

/**
 * 認証statusは正式APIを一回待機し単一JSONだけを返す。
 * @responsibility 公開CLIの受付保証を検証する。
 * @trace PRL-ST-001
 * @precondition 合成入力・有限代役だけを使用する。
 * @stimulus 正常・拒否・失敗の対象入力を渡す。
 * @observation 出力、終了値、配送値と呼出し回数。
 * @oracle 本文の期待値と一致し秘密値を公開しない。
 * @cleanup 子Process終了。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("認証statusは正式APIを一回待機し単一JSONだけを返す", () => {
  const api = coordinatorApi;
  const command = pathToFileURL(
    path.join(packageRoot, "src/cli/admin.ts"),
  ).href;
  const script = `import {mock} from "node:test";import assert from "node:assert/strict";
 const api=await import(${JSON.stringify(api)});
 mock.module(${JSON.stringify(api)},{namedExports:{...api,getAuthenticationStatus:async(r,s)=>{assert.deepEqual(r,{provider:"codex"});assert.ok(s instanceof AbortSignal);return {status:"completed",authenticationStatus:"confirmed",cleanupConfirmed:true};},authenticateProvider:()=>{throw Error("unexpected_login");}}});
 const {runCoordinatorCommand}=await import(${JSON.stringify(command)});await runCoordinatorCommand(["auth","status","codex","--json"]);`;
  const child = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
    { cwd: root, encoding: "utf8", windowsHide: true, timeout: 15000 },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), {
    status: "completed",
    authenticationStatus: "confirmed",
    cleanupConfirmed: true,
  });
  assert.equal(child.stdout.trim().split("\n").length, 1);
});

/**
 * 同一Processの配送はPID・引数・cwdを維持し、配送後の例外を秘匿する。
 * @responsibility 公開binから管理操作がCoordinatorの公開入口まで同じProcessで届き、出力不能の例外を固定理由へ閉じることを確認する。
 * @trace PRL-ST-001
 * @precondition 自己生成のGitリポジトリをcwdにし、Coordinatorの公開入口の診断だけを代役にした子Processで実binを起動する。
 * @stimulus `doctor --json` を正常と、標準出力への書込みが失敗する場合で一回ずつ実行する。
 * @observation 代役が観測したPID・cwd・診断の要求、終了値、標準エラー。
 * @oracle 代役のPIDとcwdは子Processと同じ。出力不能では終了2・固定理由で、例外の本文を出さない。
 * @cleanup 子Process終了と自己生成ディレクトリの削除。Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=System: CLIと正式APIの接続。
 */
test("同一Processの配送はPID・引数・cwdを維持し例外を秘匿する", (t) => {
  const { path: repository, cleanup } = createRepositoryTestDirectory(
    "coordinator-launch-dispatch-",
  );
  t.after(cleanup);
  spawnSync("git", ["init", "--quiet", "--template="], {
    cwd: repository,
    windowsHide: true,
  });
  const command = pathToFileURL(launcher).href;
  for (const fail of [false, true]) {
    const script = `import {mock} from "node:test";
const actual=await import(${JSON.stringify(coordinatorApi)});
mock.module(${JSON.stringify(coordinatorApi)},{namedExports:{...actual,
  diagnoseEnvironment:async(request)=>{
    process.stderr.write("fixture_diagnosis "+JSON.stringify({pid:process.pid,cwd:process.cwd(),request})+"\\n");
    if(${fail})process.stdout.write=()=>{throw Error("PRIVATE_FIXTURE_DETAIL");};
    return {status:"blocked",reason:"fixture_diagnosis"};
  }}});
process.argv=[process.execPath,${JSON.stringify(launcher)},"doctor","--json"];
await import(${JSON.stringify(command)});`;
    const child = spawnSync(
      process.execPath,
      ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
      {
        cwd: repository,
        encoding: "utf8",
        windowsHide: true,
        timeout: 15000,
        env: { ...process.env, NODE_NO_WARNINGS: "1" },
      },
    );
    const observed = child.stderr
      .split(/\r?\n/u)
      .filter((line) => line.startsWith("fixture_diagnosis "))
      .map((line) => JSON.parse(line.slice("fixture_diagnosis ".length)));
    assert.equal(observed.length, 1, child.stderr);
    assert.equal(observed[0].pid, child.pid);
    assert.equal(
      fs.realpathSync.native(observed[0].cwd),
      fs.realpathSync.native(repository),
    );
    assert.deepEqual(observed[0].request, { activeIsolation: false });
    if (fail) {
      assert.equal(child.status, 2, child.stderr);
      assert.equal(child.stdout, "");
      assert.match(child.stderr, /coordinator_launch_entry_failed/u);
      assert.doesNotMatch(child.stderr, /PRIVATE_FIXTURE_DETAIL|at file:/u);
    } else assert.notEqual(child.stdout, "");
  }
});
