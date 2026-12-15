/**
 * 隔離Packageの現在Source配置と公開技術入口を確認する。
 *
 * @packageDocumentation
 * @responsibility 旧署名graphに依存せず上位への逆依存を検出する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 固定src配下のliteral import／exportと必要なRoot API。
 * @boundary unknown gateの前提配置。完全なTypeScript解析や敵対Sourceの安全証明ではない。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  type DockerEnvironmentRequest,
  type DockerEnvironmentResult,
  type IsolationExecution,
  type ResourceCleanupResult,
  type ResourceInspection,
  type ResourceTarget,
  cleanupIsolation,
  restartDockerEnvironment,
} from "../../src/index.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

const sourceRoot = path.resolve(import.meta.dirname, "../../src");

/**
 * DI自身と宣言済み依存だけを解決できる新品ProcessでDIの独立ロードを確認する。
 * @responsibility 間接実行時依存の再流入を許可集合の外側として反証する。
 * @trace ERB-IT-014
 * @precondition 子ProcessはModule読込みだけを行う。
 * @stimulus DIのPackage Root、共通LockのPackage Root、Node builtin以外への解決を拒否する。
 * @observation 終了値と固定marker。
 * @oracle 許可集合だけでDI公開Rootの読込みが完了する。
 * @cleanup 子Processの正常close。生成物なし。
 * @boundary 実Docker・保存・実AIは実行しない。
 */
test("Host Process: DIは自身と宣言済み依存だけで公開Rootを開始する", () => {
  const target = path.join(sourceRoot, "index.ts");
  const allowed = [
    `${pathToFileURL(path.resolve(sourceRoot, "..")).href}/`,
    `${pathToFileURL(path.resolve(sourceRoot, "../../lock")).href}/`,
  ];
  const code = `import {registerHooks} from "node:module";
 const allowed=${JSON.stringify(allowed)};
 registerHooks({resolve(s,c,next){const r=next(s,c);if(r.url.startsWith("file:")&&!allowed.some(root=>r.url.toLowerCase().startsWith(root.toLowerCase())))throw Error("owner_forbidden:"+r.url);return r;}});
 await import(${JSON.stringify(pathToFileURL(target).href)});
 console.log("OWNER_INDEPENDENT");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "OWNER_INDEPENDENT");
});

/**
 * 現在の限定構文から読める依存先を配置契約へ照合する。
 *
 * @responsibility 許可集合外の依存・未知bare依存を拒否し未評価のdynamic式を見逃さない。
 * @trace ERB-IT-004
 * @precondition fileは固定Sourceまたはメモリ内負例の所在である。
 * @stimulus literalのimport／再exportとdynamic importを読み取る。
 * @observation 不許可の依存先または非literal dynamicでassertionが失敗する。
 * @oracle Node builtin、同src内、共通Lockの宣言済みRootだけを許可する。
 * @cleanup N/A: 読取りと文字列処理だけ。
 * @boundary 通常Source配置の回帰であり任意TypeScript構文の完全検査ではない。
 */
function assertDependencyBoundary(file: string, text: string) {
  for (const match of text.matchAll(/\bimport\s*\(([^)]*)\)/gu)) {
    assert.match(
      match[1]?.trim() ?? "",
      /^(?:"[^"\\\r\n]*"|'[^'\\\r\n]*')$/u,
      "nonliteral_dynamic_import",
    );
  }
  for (const match of text.matchAll(
    /(?<![.\w])\b(?:from|import)\s*(?:\(\s*)?["']([^"'\r\n]+)["']/gu,
  )) {
    const specifier = match[1];
    assert.ok(specifier);
    if (isBuiltin(specifier)) continue;
    if (specifier === "@qual-lab/crdd-lock") continue;
    assert.ok(specifier.startsWith("."), `unknown_dependency:${specifier}`);
    const resolved = path.resolve(path.dirname(file), specifier);
    const relative = path.relative(sourceRoot, resolved);
    assert.ok(
      relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative),
      `dependency_outside_owner:${specifier}`,
    );
  }
}

/**
 * 固定Source全数を同じ判定へ渡す。
 *
 * @responsibility 負例だけでなく現在の実Sourceへ配置契約を適用する。
 * @trace ERB-IT-004
 * @precondition 現在Checkoutのsrcを読める。
 * @stimulus Directoryを列挙し各TypeScriptファイルを読み取る。
 * @observation 全対象が同じ判定を通る。
 * @oracle linkやSourceなしを正常母集団としない。
 * @cleanup N/A: ファイル作成・Process起動なし。
 * @boundary 現行Source→限定依存検査。
 */
test("隔離Sourceは同Packageと宣言済みPackage RootとNode builtinだけを参照する", () => {
  const pending = [sourceRoot];
  let files = 0;
  while (pending.length) {
    const directory = pending.pop();
    assert.ok(directory);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      assert.equal(entry.isSymbolicLink(), false, file);
      if (entry.isDirectory()) pending.push(file);
      else if (entry.isFile() && entry.name.endsWith(".ts")) {
        assertDependencyBoundary(file, fs.readFileSync(file, "utf8"));
        files += 1;
      }
    }
  }
  assert.ok(files > 0);
});

/**
 * 通常の依存構文と逆依存の反例を確認する。
 *
 * @responsibility type-onlyや再exportを名前だけで許可しない。
 * @trace ERB-IT-004
 * @precondition メモリ内Sourceだけを使う。
 * @stimulus 正常五形と上位・他Package内部・未知module・非literalを渡す。
 * @observation 正常の受理と各反例の指定理由による拒否。
 * @oracle 全反例が例外を起こし現在Sourceへの判定と同じ関数を使用する。
 * @cleanup N/A: メモリ内だけ。
 * @boundary import先の配置検査。実Moduleの安全性は主張しない。
 */
test("逆依存・他Package内部参照・未知module・非literalの取りこぼしを拒否する", () => {
  const file = path.join(sourceRoot, "index.ts");
  for (const text of [
    'import fs from "node:fs";',
    'import type { Value } from "./execution/plan.ts";',
    'export { Value } from "@qual-lab/crdd-lock";',
    'const selected = import("./execution/plan.ts");',
    'const marker = Buffer.from("CRDDDR06");',
  ])
    assert.doesNotThrow(() => assertDependencyBoundary(file, text));
  assert.throws(
    () =>
      assertDependencyBoundary(
        file,
        'import type { ProviderAdvicePlan } from "../../ai-adapter/src/index.ts";',
      ),
    /dependency_outside_owner/u,
  );
  for (const owner of ["executor", "coordinator", "ai-adapter"]) {
    const target = `../../${owner}/src/index.ts`;
    for (const text of [
      `import type { Value } from "${target}";`,
      `export { Value } from "${target}";`,
      `const selected = import("${target}");`,
    ])
      assert.throws(
        () => assertDependencyBoundary(file, text),
        /dependency_outside_owner/u,
      );
  }
  for (const specifier of ["../../lock/src/index.ts", "../../../../outside.ts"])
    assert.throws(
      () =>
        assertDependencyBoundary(file, `import { Value } from "${specifier}";`),
      /dependency_outside_owner/u,
    );
  for (const specifier of ["node:not-a-real-module", "unknown-package"]) {
    assert.throws(
      () =>
        assertDependencyBoundary(file, `import { Value } from "${specifier}";`),
      /unknown_dependency/u,
    );
  }
  for (const expression of [
    "variable",
    '"./execution/" + variable',
    'condition ? "./execution/plan.ts" : variable',
    '("./execution/plan.ts")',
    '"./execution/plan.ts", { with: {} }',
    '"./execution/command\\u002dplan.ts"',
  ])
    assert.throws(
      () =>
        assertDependencyBoundary(
          file,
          `const selected = import(${expression});`,
        ),
      /nonliteral_dynamic_import/u,
    );
});

/**
 * Package Rootの実行時公開集合を閉集合として確認する。
 * @responsibility Source中の同名文字列だけで公開成立とせず、未宣言の内部入口の再流入も許さない。
 * @trace ERB-IT-004
 * @precondition 現行RootのES Moduleを読み込む。
 * @stimulus Rootの全exportを取得する。
 * @observation export名の集合と各値の型。
 * @oracle 公開集合が固定の技術入口と完全一致し、すべて実関数である。
 * @cleanup N/A: 関数は呼び出さず外部Effectを発行しない。
 * @boundary 公開APIの存在だけで実Dockerの成立は主張しない。
 */
test("隔離Package Rootは固定の技術入口だけを公開する", async () => {
  const namespace = await import("../../src/index.ts");
  const expected = [
    "buildWorkspaceSubmoduleMountPair",
    "captureIsolationSettings",
    "cleanupIsolation",
    "describeIsolationConfiguration",
    "executeIsolation",
    "initializeIsolation",
    "inspectIsolation",
    "prepareIsolation",
    "restartDockerEnvironment",
    "startDockerEnvironment",
  ];
  assert.deepEqual(Object.keys(namespace).sort(), expected);
  for (const name of expected)
    assert.equal(
      typeof (namespace as Record<string, unknown>)[name],
      "function",
      name,
    );
});

/**
 * 固定Probeの公開記述が移管前の技術値を維持することを確認する。
 * @responsibility Image正本の再利用と公開利用側の互換性を独立期待値で照合する。
 * @trace ERB-IT-004
 * @precondition 公開Rootの純粋記述だけを使用する。
 * @stimulus 合成相関IDを渡す。
 * @observation Image・Engine・profileを読む。
 * @oracle 固定期待値と一致する。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary 実Docker・AIを呼び出さない。
 */
test("固定Probe記述は共通Image正本へ移しても公開値を維持する", async () => {
  const { describeIsolationConfiguration } = await import("../../src/index.ts");
  assert.deepEqual(describeIsolationConfiguration(), {
    image:
      "python@sha256:d67a7b66b989ad6b6d6b10d428dcc5e0bfc3e5f88906e67d490c4d3daac57047",
    engine: "docker_desktop_linux_named_pipe",
    runtimeProfile: {
      backend: "docker_desktop_linux",
      endpoint: "local_named_pipe",
      dockerCliTrust: "fixed_path_and_operation_identity",
      imagePinnedByDigest: true,
      networkMode: "none",
    },
  });
});

/**
 * 共通公開型の相関と、対象ごとの同期性を型の反例で固定する。
 * @responsibility Unionでmode/inputを交差させず、観測入力を廃棄へ流用しない。
 * @trace ERB-IT-004
 * @precondition 共通Root型だけから三資源と二環境modeを構成する。
 * @stimulus 正例とts-expect-errorによる用途違いの代入を型検査する。
 * @observation 型検査成功、負例の拒否と関数値の存在。
 * @oracle 元Promise・同期Container結果・Snapshot Handleの相関を保持する。
 * @cleanup N/A: 検査関数は呼ばず実操作を発行しない。
 * @boundary 型契約のみ。実Dockerの成功を主張しない。
 */
test("共通公開型はmode・資源・操作と戻り値の対応を維持する", () => {
  const verify = (
    restart: DockerEnvironmentRequest<"restart">,
    repair: DockerEnvironmentRequest<"repair">,
    directory: ResourceTarget<"directory", "inspect">,
    disposal: ResourceTarget<"directory", "cleanup">,
    container: ResourceTarget<"container">,
    snapshot: ResourceTarget<"snapshot">,
  ) => {
    const selected: DockerEnvironmentRequest = repair;
    // @ts-expect-error restartへrepair入力を混ぜない。
    const mixed: DockerEnvironmentRequest = {
      mode: "restart",
      input: repair.input,
    };
    // @ts-expect-error 未知modeの契約はない。
    const unknown: DockerEnvironmentRequest<"unknown"> = restart;
    // @ts-expect-error 観測用Directory入力は廃棄許可を持たない。
    const wrongDisposal: ResourceTarget<"directory", "cleanup"> = directory;
    // @ts-expect-error Container入力をSnapshot入力にしない。
    const wrongSnapshot: ResourceTarget<"snapshot"> = container;
    const restarted: Promise<DockerEnvironmentResult<"restart">> =
      restartDockerEnvironment(restart, ISOLATION_SETTINGS);
    const repaired: Promise<DockerEnvironmentResult<"repair">> =
      restartDockerEnvironment(repair, ISOLATION_SETTINGS);
    const disposed: Promise<ResourceCleanupResult<"directory">> =
      cleanupIsolation(disposal, ISOLATION_SETTINGS);
    const cleaned: ResourceCleanupResult<"container"> = cleanupIsolation(
      container,
      ISOLATION_SETTINGS,
    );
    const running: IsolationExecution = cleanupIsolation(
      snapshot,
      ISOLATION_SETTINGS,
    );
    const observed: ResourceInspection<"directory"> = null;
    // @ts-expect-error Container回収を非同期結果と偽らない。
    const wrongPromise: Promise<ResourceCleanupResult<"container">> =
      cleanupIsolation(container, ISOLATION_SETTINGS);
    void [
      selected,
      mixed,
      unknown,
      wrongDisposal,
      wrongSnapshot,
      restarted,
      repaired,
      disposed,
      cleaned,
      running,
      observed,
      wrongPromise,
    ];
  };
  assert.equal(typeof verify, "function");
});

/**
 * 隔離SourceにShell依存のJSON搬送を導入せず、子Processを起動するSourceを固定集合へ閉じる。
 * @responsibility Coordinatorの横断棚卸しから移管した、DI Source自身の禁止パターンとchild_process利用箇所を確認する。
 * @trace ERB-IT-004
 * @precondition 現在の`src/`配下のTypeScriptだけを読む。
 * @stimulus 全Sourceの本文を禁止パターンと`node:child_process`のimportで走査する。
 * @observation 一致したFileと禁止パターン、`node:child_process`を読み込むSource一覧。
 * @oracle 禁止パターンに一致せず、`node:child_process`を読み込むSourceが固定の6Fileに一致する。
 * @cleanup N/A: 読取りだけ。
 * @boundary 型専用importも含むSource棚卸しであり、実Process発行・Authorityの証明ではない。
 */
test("隔離SourceはShell依存のJSON搬送を持たず子Process起動を固定箇所へ閉じる", () => {
  const forbiddenPatterns = [
    /StandardInputEncoding/u,
    /Start-Process/u,
    /ConvertTo-Json/u,
    /shell\s*:\s*true/u,
  ];
  const files = fs
    .readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => path.join(entry.parentPath, entry.name));
  const childProcessImportSources: string[] = [];
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const pattern of forbiddenPatterns)
      assert.equal(pattern.test(source), false, `${file}: ${pattern.source}`);
    if (source.includes('from "node:child_process"'))
      childProcessImportSources.push(
        path.relative(sourceRoot, file).replaceAll("\\", "/"),
      );
  }
  assert.deepEqual(
    childProcessImportSources.sort(),
    [
      "cleanup/container.ts",
      "cleanup/execute.ts",
      "docker-desktop/backend.ts",
      "docker-desktop/engine.ts",
      "docker-desktop/restart-state.ts",
      "process/start.ts",
    ].sort(),
  );
});
