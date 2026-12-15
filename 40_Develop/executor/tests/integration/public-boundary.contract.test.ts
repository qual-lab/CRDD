/**
 * Coordinatorを読み込めない環境で単段Executorの公開境界を確認する。
 * @packageDocumentation
 * @responsibility 独立ロード・有限代役上の単段生涯と私有Ownerの非公開を検査する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @level IT
 * @scope Source、新品子Processと自己生成のRepository-local試験領域。Docker・AI・既存保存領域は利用しない。
 * @boundary Executor公開RootとCoordinatorの依存方向。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyStandaloneProviderAttempt } from "../system/manual/verify-provider-attempt.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * 技術試験領域の失敗観測はモデル保存例外へ依存しない。
 * @responsibility 上位Module解決禁止の下で全失敗情報とEffect前停止を確認する。
 * @trace ERB-IT-002
 * @precondition 新品NodeでEM／Coordinatorの読込みと書込み／Process起動を拒否する。
 * @stimulus 単独試験の領域準備と二つの検証入口をimportする。
 * @observation 禁止先の解決と書込み・子Processの試行回数。
 * @oracle 上位とVCを読み込まず、Effectを発行しない。
 * @cleanup 子Process終了のみ。Filesystem上の試験物は作らない。
 * @boundary 技術補助と単独検証入口の読込み。モデル記録／CLI搬送は別の接続検証で確認する。
 */
test("Host Process: 単独検証のimportは上位Package・VC・Effectを必要としない", () => {
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
      import assert from 'node:assert/strict';
      import fs from 'node:fs';
      import cp from 'node:child_process';
      import {registerHooks,syncBuiltinESMExports} from 'node:module';
      registerHooks({resolve(s,c,n){const r=n(s,c);
        if(['/execution-model/','/coordinator/','/version-control/'].some(part=>r.url.includes(part)))throw Error('upper_owner_forbidden');
        return r;
      }});
      let effects=0;
      const forbidden=()=>{effects++;throw Error('effect_forbidden');};
      for(const name of ['writeFileSync','mkdirSync','mkdtempSync','rmSync','unlinkSync'])fs[name]=forbidden;
      for(const name of ['spawn','spawnSync','fork','exec','execSync','execFile','execFileSync'])cp[name]=forbidden;
      syncBuiltinESMExports();
      const api=await import(${JSON.stringify(new URL("../support/repository-test-directory.ts", import.meta.url).href)});
      await import(${JSON.stringify(new URL("../system/manual/verify-provider-attempt.ts", import.meta.url).href)});
      await import(${JSON.stringify(new URL("../system/manual/verify-provider-home.ts", import.meta.url).href)});
      assert.equal(typeof api.createRepositoryTestDirectory,'function');
      assert.equal(effects,0);
      `,
    ],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(child.error, undefined);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
});

/**
 * 独立ロードと拒否経路の境界を反証する。
 * @responsibility Coordinator抜きのRootロードと私有状態の非公開を確認する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @precondition 現在のSourceとNodeだけを使用する。
 * @stimulus Coordinator解決を拒否してRootと単段検証器を読み込む。
 * @observation 子Process終了値、公開値・公開型の集合とimport時のEffect数。
 * @oracle 公開集合が閉集合と完全一致し、import時にEffectを発行しない。
 * @cleanup 子Processの同期終了を確認する。外部試験物は生成しない。
 * @boundary 独立Libraryの公開Root。正常実行の成立は別の有限Controller結合試験で確認する。
 */
test("Host Process: ExecutorはCoordinator非存在でロードでき、公開集合は閉集合と一致する", () => {
  const publicSource = fs.readFileSync(
    new URL("../../src/index.ts", import.meta.url),
    "utf8",
  );
  const publicTypes = [
    ...publicSource.matchAll(/export type\s*\{([^}]+)\}/g),
  ].flatMap((match) => (match[1] ?? "").split(",").map((name) => name.trim()));
  // 公開型は閉集合として完全一致で固定する。
  assert.deepEqual(
    publicTypes.filter(Boolean).sort(),
    [
      "AttemptCancelInput",
      "AttemptDiagnosticNotice",
      "AttemptFailureReason",
      "AttemptResultReason",
      "AttemptTerminalObservation",
      "AuthenticationOptions",
      "CancelArguments",
      "CancelResult",
      "CompletionResult",
      "Executor",
      "ExecutorCallbacks",
      "ExecutorRequest",
      "IsolationProbeFacts",
      "IsolationProbeOptions",
      "PrimaryFailureDiagnostic",
      "ProcessStartedNotice",
      "RecordProjection",
      "ResourceCleanupCallbacks",
      "ResourceCleanupResult",
      "ResourceInspection",
      "ResourceSnapshot",
      "ResourceTarget",
      "StartInput",
      "StartResult",
      "WorkspaceSubmoduleMount",
    ].sort(),
  );
  const executionSource = fs.readFileSync(
    new URL("../../src/lifecycle/attempt.ts", import.meta.url),
    "utf8",
  );
  const functionPositions = [
    "export async function cancel(",
    "export function abandon(",
    "export function createAttemptExecutor(",
    "function prepareAttempt(",
  ].map((name) => executionSource.indexOf(name));
  assert.ok(
    functionPositions.every(
      (position, i) =>
        position >= 0 &&
        (i === 0 || position > (functionPositions[i - 1] ?? Infinity)),
    ),
  );
  assert.match(
    publicSource,
    /export type \{[^}]*\bExecutorCallbacks\b[^}]*\} from "\.\/lifecycle\/types\.ts"/,
  );
  assert.deepEqual(
    fs.readdirSync(new URL("../../src/lifecycle/", import.meta.url)).sort(),
    [
      "attempt.ts",
      "authentication.ts",
      "cleanup.ts",
      "execute.ts",
      "probe.ts",
      "types.ts",
    ],
  );
  const root = new URL("../../src/index.ts", import.meta.url).href;
  const verification = new URL(
    "../system/manual/verify-provider-attempt.ts",
    import.meta.url,
  ).href;
  const script = `
    import assert from 'node:assert/strict';
    import {registerHooks} from 'node:module';
    // 解決先はNode builtinと、Executor自身・宣言済み依存の閉集合だけに限る。
    const allowed=['/executor/','/ai-adapter/','/docker-isolation/','/lock/'];
    registerHooks({resolve(s,c,n){
      const resolved=n(s,c);
      if(!resolved.url.startsWith('node:')&&!allowed.some(part=>resolved.url.includes('/40_Develop'+part)))throw Error('dependency_outside_closed_set');
      return resolved;
    }});
    const api=await import(${JSON.stringify(root)});
    assert.deepEqual(Object.keys(api).sort(), [
      "acquireProviderHomeLock",
      "createExecutor",
      "inspectResources",
      "cleanupResources",
      "readReleasedAttemptFailureSummary",
      "readReleasedAttemptReviewSummary",
      "verifyAttemptHomeRelease",
      "verifyAttemptResourcesClosed",
      "readProviderHomeLockRequest",
      "verifyReleasedAttemptCompletion",
    ].sort());
    // 名前付き領域APIの依存Sourceを先にロードし、以下ではTool自体のimport Effectを検査する。
    await import(${JSON.stringify(new URL("../support/repository-test-directory.ts", import.meta.url).href)});
    const {default:fs}=await import('node:fs');
    const {default:childProcess}=await import('node:child_process');
    const {syncBuiltinESMExports}=await import('node:module');
    const {fileURLToPath}=await import('node:url');
    let effects=0;
    const originalOpen=fs.openSync,originalClose=fs.closeSync,loaderDescriptors=new Set();
    fs.openSync=(name,flags,...rest)=>{
      const sourceName=name instanceof URL?fileURLToPath(name):name;
      if(sourceName===fileURLToPath(${JSON.stringify(verification)})&&(flags==='r'||flags===0)){
        const descriptor=originalOpen(name,flags,...rest);loaderDescriptors.add(descriptor);return descriptor;
      }
      effects++;throw Error('import_effect_forbidden');
    };
    fs.closeSync=descriptor=>{
      if(loaderDescriptors.delete(descriptor))return originalClose(descriptor);
      effects++;throw Error('import_effect_forbidden');
    };
    for(const [object,methods] of [[fs,['writeFileSync','mkdirSync','mkdtempSync','rmSync','unlinkSync']],
      [childProcess,['spawn','spawnSync','execFile','execFileSync','fork']]])
      for(const method of methods)object[method]=()=>{effects++;throw Error('import_effect_forbidden');};
    syncBuiltinESMExports();
    const verification=await import(${JSON.stringify(verification)});
    assert.equal(typeof verification.verifyStandaloneProviderAttempt,'function');
    assert.equal(effects,0);
    assert.equal(loaderDescriptors.size,0);
    registerHooks({load(url,context,next){
      const loaded=next(url,context);
      if(url.startsWith(${JSON.stringify(verification)}+'?mutation=')){
        const method=new URL(url).searchParams.get('mutation');
        assert.ok(['openSync','unlinkSync'].includes(method));
        return {...loaded,source:String(loaded.source)+'\\nfs.'+method+'("not-accessed","wx");'};
      }
      return loaded;
    }});
    for(const method of ['openSync','unlinkSync'])
      await assert.rejects(import(${JSON.stringify(verification)}+'?mutation='+method),/import_effect_forbidden/);
    assert.equal(effects,2);
    assert.equal(loaderDescriptors.size,0);
  `;
  const child = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    },
  );
  assert.equal(child.error, undefined);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
});

/**
 * Coordinatorなしの単段開始から終了相関までを反証する。
 * @responsibility 公開Executorの正常・取消・清掃不明と通知失敗を有限の隔離代役で確認する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @precondition 新品子ProcessでCoordinatorの解決を禁止する。
 * @stimulus 正常、待機中の取消、清掃不明、発行前通知の失敗をExecutorに与える。
 * @observation 九purposeの順序、開始・wait・終了回数、元通知と終端相関。
 * @oracle 取消はjoinと清掃まで未完了、不明はexact回復参照保持。一回消費・別管理参照の取消拒否・終了後取消拒否を確認する。
 * @cleanup 全completionと子Process終了後、自己生成Rootを確認・通常削除して不存在を確認する。
 * @boundary 公開Executor・試験用のHome排他と報告保存。実運用のHome、Host保存、実Dockerは使わない。
 */
test("Host Process: 公開Executorは四つの終了条件と元Ownerを維持する", () => {
  verifyStandaloneProviderAttempt();
});

/**
 * Executor Sourceの依存を宣言済みの閉集合へ限る。
 * @responsibility 同Package・Node builtin・package.jsonの宣言済み依存以外のimportをSource本文から反証する。
 * @trace ERB-IT-004
 * @precondition Executor自身のSourceとpackage.jsonだけを読む。
 * @stimulus src配下の全TypeScript Fileのimport指定子を照合する。
 * @observation import指定子。
 * @oracle 全指定子が相対Path・`node:`・宣言済み依存のいずれかに一致し、相対Pathはsrc配下に留まる。
 * @cleanup N/A: Source読取りのみ。
 * @boundary Source依存の契約。動的資源不存在の証明には使わない。
 */
test("Executor Sourceは同Package・Node builtin・宣言済み依存だけを参照する", () => {
  const root = new URL("../../src/", import.meta.url);
  const dependencies = new Set(
    Object.keys(
      (
        JSON.parse(
          fs.readFileSync(
            new URL("../../package.json", import.meta.url),
            "utf8",
          ),
        ) as { dependencies: Record<string, string> }
      ).dependencies,
    ),
  );
  const sourceRoot = fileURLToPath(root);
  let files = 0;
  for (const entry of fs.readdirSync(root, { recursive: true })) {
    if (!String(entry).endsWith(".ts")) continue;
    files += 1;
    const file = path.join(sourceRoot, String(entry));
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/gu,
    )) {
      const specifier = match[1] ?? "";
      if (specifier.startsWith(".")) {
        const relative = path.relative(
          sourceRoot,
          path.resolve(path.dirname(file), specifier),
        );
        assert.ok(
          !relative.startsWith("..") && !path.isAbsolute(relative),
          `${entry}: ${specifier}`,
        );
      } else
        assert.ok(
          specifier.startsWith("node:") || dependencies.has(specifier),
          `${entry}: ${specifier}`,
        );
    }
  }
  assert.ok(files > 0);
});

/** 単段検証補助は公開入口だけを実行経路とし、管理情報は現存Sourceへ接続する。 @trace ERB-IT-004 */
test("単段検証補助とSymbol管理情報は現行Executor Sourceへ接続する", () => {
  const fixture = fs.readFileSync(
    new URL("../support/task-trial.ts", import.meta.url),
    "utf8",
  );
  assert.deepEqual(
    [...fixture.matchAll(/from ["']([^"']+)["']/gu)].map((match) => match[1]),
    [
      "node:crypto",
      "node:fs",
      "node:path",
      "@qual-lab/crdd-ai-adapter",
      "@qual-lab/crdd-docker-isolation",
      "../../src/index.ts",
    ],
  );
  const root = new URL("../../", import.meta.url);
  const manifest = JSON.parse(
    fs.readFileSync(new URL("symbol.json", root), "utf8"),
  ) as { symbols: { symbolId: string; path: string }[] };
  const ids = new Set<string>();
  for (const symbol of manifest.symbols) {
    assert.equal(ids.has(symbol.symbolId), false, symbol.symbolId);
    ids.add(symbol.symbolId);
    assert.equal(
      fs.statSync(new URL(symbol.path, root)).isFile(),
      true,
      `executor:${symbol.symbolId}`,
    );
  }
});

/**
 * 固定Taskの構築と合成FileのOracleを外部実行なしで検査する。
 * @responsibility 両Provider三用途と未知File・内容差・実体差の保持を反証する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @effect 新品のRepository-local合成領域だけ。
 * @boundary Docker・Native・認証・外部AIは使用しない。
 */
test("固定Task試験は両Providerの計画と実Fileの相関を検査する", async () => {
  const api = await import("../support/task-trial.ts");
  for (const provider of ["codex", "claude"] as const)
    for (const mode of ["edit", "review", "cancel"] as const) {
      const spec = api.describeTaskTrial(provider, mode);
      const directory = createRepositoryTestDirectory("task-oracle-");
      const root = directory.path;
      const home = {
        provider,
        providerHomeIdentityHash: "a".repeat(64),
        stableLogicalHomeBindingHash: "d".repeat(64),
      };
      const request = api.buildTaskTrialRequest(
        spec,
        root,
        home,
        "C:\\synthetic-home-not-used",
      );
      assert.equal(request.purpose, "task");
      assert.equal(request.purpose === "task" && request.input, spec.prompt);
      const executor = (await import("../../src/index.ts")).createExecutor(
        request,
        {
          ...{
            paths: {
              tmp: path.join(root, "tmp"),
            },
          },
          settings: Object.freeze({
            windowsDirectory: "C:\\Windows",
            userHomeDirectory: "C:\\Users\\test",
          }),
        },
      );
      assert.ok(executor);
      const plan = executor.recordProjection;
      assert.equal(
        plan.workspaceMountMode,
        mode === "review" ? "read_only" : "read_write",
      );
      assert.equal(
        request.purpose === "task" && request.taskRole,
        mode === "review" ? "reviewer" : "executor",
      );
      const receipt = api.createTaskTrialFixture(root, mode);
      const source = path.join(root, "work", "source.txt");
      if (mode === "edit") fs.writeFileSync(source, api.TASK_TRIAL_TEXT);
      const normalized =
        mode === "review"
          ? { decision: "approved", findingCount: 0 }
          : { status: "completed", changedPaths: ["source.txt"] };
      if (mode !== "cancel")
        assert.equal(
          api.verifyTaskTrialResult(root, mode, receipt, normalized),
          true,
        );
      assert.equal(
        api.inspectTaskTrialFixture(root, mode, {
          ...receipt,
          rootIdentity: "0:0:0",
        }),
        false,
      );
      fs.writeFileSync(source, "partial");
      assert.equal(api.inspectTaskTrialFixture(root, mode, receipt), false);
      assert.equal(api.cleanupTaskTrialFixture(root, mode, receipt), false);
      fs.writeFileSync(
        source,
        mode === "cancel" ? "BASE\n" : api.TASK_TRIAL_TEXT,
      );
      const unknown = path.join(root, "work", "unknown.txt");
      fs.writeFileSync(unknown, "synthetic");
      assert.equal(api.cleanupTaskTrialFixture(root, mode, receipt), false);
      fs.unlinkSync(unknown);
      assert.equal(api.cleanupTaskTrialFixture(root, mode, receipt), true);
      assert.deepEqual(fs.readdirSync(root), []);
      directory.cleanup();
    }
});
