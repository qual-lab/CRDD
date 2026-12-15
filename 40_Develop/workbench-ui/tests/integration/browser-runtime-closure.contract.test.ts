/**
 * Workbench画面の実行時依存と配布物を、画面パッケージ自身の資源だけで検証する。
 *
 * @packageDocumentation
 * @responsibility Browser入口の依存閉包、Serverの型参照の入口、配布物とGit Indexの一致、Serverの固定Routeとの前提を確かめる。
 * @trace ERB-IT-021
 * @level IT
 * @scope workbench、browser-client、dependency-closure、distribution-shell
 * @boundary ERB-IT-021=Direct Boundary: 画面Source・画面配布物→Browser依存閉包とGit Index。下流は公開入口の解決だけを使う。
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const packageRoot = path.resolve(import.meta.dirname, "../..");
const repositoryRoot = path.resolve(packageRoot, "../..");
const clientRoot = path.join(packageRoot, "src");

/**
 * Import／Export宣言がRuntime valueを搬送するか判定する。
 * @trace ERB-IT-021
 * @input Import／Export宣言のmodule clause文字列。
 * @returns Runtime value依存ならtrue。
 */
function carriesRuntimeValue(clause: string): boolean {
  const normalized = clause.trim();
  if (normalized.startsWith("type ")) return false;
  if (!normalized.startsWith("{")) return true;
  const body = normalized.replace(/^\{/u, "").replace(/\}$/u, "");
  return body
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .some((value) => !value.startsWith("type "));
}

/**
 * 画面Source一件のRuntime module参照を抽出する。
 * @trace ERB-IT-021
 * @input 画面パッケージ内のTypeScript／TSX Source。
 * @returns Runtime valueとして到達するmodule specifier集合。
 * @failure 非Literal dynamic importは閉じた依存へ推測せず例外にする。
 */
function runtimeSpecifiers(filePath: string): readonly string[] {
  const source = readFileSync(filePath, "utf8");
  const found = new Set<string>();
  const declarations =
    /(?:^|\n)\s*(?:import|export)\s+((?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+))?))\s+from\s+["']([^"']+)["']\s*;/gu;
  for (const match of source.matchAll(declarations))
    if (carriesRuntimeValue(match[1] ?? "")) found.add(match[2] ?? "");
  const sideEffects = /(?:^|\n)\s*import\s+["']([^"']+)["']\s*;/gu;
  for (const match of source.matchAll(sideEffects)) found.add(match[1] ?? "");
  const dynamicImports = [...source.matchAll(/\bimport\s*\(/gu)];
  const literalDynamicImports = [
    ...source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu),
  ];
  if (dynamicImports.length !== literalDynamicImports.length)
    throw new Error("workbench_dynamic_import_not_closed");
  for (const match of literalDynamicImports) found.add(match[1] ?? "");
  return Object.freeze([...found]);
}

/**
 * 相対module specifierを画面Source内の絶対Pathへ解決する。
 * @trace ERB-IT-021
 * @failure 画面パッケージ外への参照と拡張子なしを拒否する。
 */
function resolveLocalSource(importer: string, specifier: string): string {
  const resolved = path.resolve(path.dirname(importer), specifier);
  const relative = path.relative(packageRoot, resolved);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    !/\.[cm]?[jt]sx?$/u.test(resolved)
  )
    throw new Error("workbench_local_runtime_dependency_invalid");
  return resolved;
}

/**
 * BrowserがServer実装や別専門PackageのRuntimeへ直接依存しないことを確認する。
 * @responsibility 共有純粋検査と型参照をServer実行から分離する。
 * @trace ERB-IT-021
 * @stimulus Client入口から相対Sourceを再帰走査し、記録ID文法の公開入口を新品子Processで読み込む。
 * @observation Local Sourceの所有Folder、外部Package集合、Server型の参照先と記録ID文法の読込み集合。
 * @oracle RuntimeをUI内に閉じ、Server型は型専用のパッケージルートからのみ参照し、記録ID文法は他のModuleを読まない。
 * @cleanup 子Processの終了を確認する。Browser・Serverを起動しない。
 * @boundary Browser Build入口からの実行時依存。下流は公開入口の解決だけを使う。
 */
test("Workbench BrowserのRuntimeはUIと依存のない記録ID文法だけを読む", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(packageRoot, "package.json"), "utf8"),
  );
  assert.equal(manifest.dependencies?.["@qual-lab/crdd-server"], undefined);
  assert.equal(
    manifest.devDependencies?.["@qual-lab/crdd-server"],
    "file:../crdd-server",
  );
  // Serverの公開入口が解決できることだけを確かめ、内部Sourceは読まない。
  assert.ok(import.meta.resolve("@qual-lab/crdd-server/cli"));
  let serverTypeImports = 0;
  const pending = [path.join(clientRoot, "main.tsx")];
  const visited = new Set<string>();
  const recordIdentity = "@qual-lab/crdd-document-model/record-identity";
  const external = new Set([
    "react",
    "react-dom/client",
    "react-router",
    "react-router/dom",
    "@tanstack/react-query",
    recordIdentity,
  ]);
  // 記録ID文法は公開入口を新品の子で読み込み、他のModuleへ到達しないことを観測する。
  const probe = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import {registerHooks} from 'node:module';
       const target=import.meta.resolve(${JSON.stringify(recordIdentity)});
       const seen=[];
       registerHooks({resolve(s,c,next){const r=next(s,c);seen.push(r.url);return r;}});
       await import(${JSON.stringify(recordIdentity)});
       process.stdout.write(JSON.stringify({target,seen}));`,
    ],
    {
      cwd: packageRoot,
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
    },
  );
  assert.equal(probe.error, undefined);
  assert.equal(probe.signal, null);
  assert.equal(probe.status, 0, probe.stderr);
  const observed = JSON.parse(probe.stdout) as {
    target: string;
    seen: string[];
  };
  assert.deepEqual(
    observed.seen,
    [observed.target],
    "browser_record_identity_is_a_runtime_leaf",
  );
  while (pending.length > 0) {
    const current = pending.pop();
    assert.ok(current);
    if (visited.has(current)) continue;
    visited.add(current);
    assert.ok(
      current.startsWith(clientRoot + path.sep),
      "browser_runtime_owner",
    );
    for (const [, specifier] of readFileSync(current, "utf8").matchAll(
      /\bfrom\s+["'](\.[^"']+|@qual-lab\/crdd-server[^"']*)["']/gu,
    )) {
      assert.ok(specifier);
      if (specifier.startsWith("@qual-lab/")) {
        assert.equal(specifier, "@qual-lab/crdd-server");
        serverTypeImports++;
        continue;
      }
      // 相対参照は画面パッケージ内に閉じる（Serverの内部Sourceへ到達しない）。
      resolveLocalSource(current, specifier);
    }
    for (const specifier of runtimeSpecifiers(current)) {
      if (specifier.startsWith("."))
        pending.push(resolveLocalSource(current, specifier));
      else
        assert.ok(
          external.has(specifier),
          `browser_runtime_external_allowlist: ${specifier} from ${path.basename(current)}`,
        );
    }
  }
  assert.ok(visited.has(path.join(clientRoot, "api/response.ts")));
  assert.ok(serverTypeImports > 0);
  assert.ok(visited.has(path.join(clientRoot, "api/repository.ts")));
  assert.ok(visited.has(path.join(clientRoot, "api/queries.ts")));
});

/**
 * WorkbenchのHTML・CSS・JS配布物がGit Indexと一致することを検証する。
 *
 * @responsibility Vite生成物が固定Pathの通常Fileであり、Git Indexの追跡Blobと同一であることを保証する。
 * @trace ERB-IT-021
 * @precondition Workbench Buildが固定PathへBrowser Bundleを生成済みである。
 * @stimulus BundleのFile種別、Git Index EntryおよびWorking Tree Blobを観測する。
 * @observation 固定Asset Path、Index mode、Index Blob IDおよびWorking Tree Blob IDを取得する。
 * @oracle 固定3ファイルが通常Fileであり、それぞれGit Indexの通常Blobと同一である。
 * @cleanup N/A: FilesystemとGit Indexを読取るだけである。
 * @boundary ERB-IT-021=Direct Boundary: Vite Build Artifact→Git Index
 */
test("WorkbenchのHTML・CSS・JS配布物はGit Indexと一致する", () => {
  for (const file of [
    "index.html",
    "workbench.css",
    "assets/workbench-client.js",
  ]) {
    const relativeAsset = `40_Develop/workbench-ui/dist/client/${file}`;
    const assetPath = path.join(packageRoot, "dist", "client", file);
    assert.equal(
      path.relative(repositoryRoot, assetPath).split(path.sep).join("/"),
      relativeAsset,
    );
    assert.equal(existsSync(assetPath), true, relativeAsset);
    const assetStatus = lstatSync(assetPath);
    assert.equal(assetStatus.isSymbolicLink(), false, relativeAsset);
    assert.equal(assetStatus.isFile(), true, relativeAsset);
    const indexEntry = execFileSync(
      "git",
      [
        "-C",
        repositoryRoot,
        "ls-files",
        "--stage",
        "--error-unmatch",
        "--",
        relativeAsset,
      ],
      { encoding: "utf8", windowsHide: true },
    ).trim();
    const match = /^(100644) ([0-9a-f]{40,64}) 0\t(.+)$/u.exec(indexEntry);
    assert.notEqual(match, null);
    assert.equal(match?.[3], relativeAsset);
    const workingBlob = execFileSync(
      "git",
      ["-C", repositoryRoot, "hash-object", "--no-filters", "--", assetPath],
      { encoding: "utf8", windowsHide: true },
    ).trim();
    assert.equal(workingBlob, match?.[2], relativeAsset);
  }
});

/**
 * 追跡済みの画面配布物が、Serverの固定Routeとクライアント描画の前提を満たすことを検証する。
 *
 * @responsibility Serverが配信する固定名の殻・CSS・JSの参照と描画入口を、画面の実配布物から確かめる。
 * @trace ERB-IT-021
 * @precondition 画面の配布物がGitで追跡されている（前段の試験が一致を確認する）。
 * @stimulus 配布物の3ファイルをファイルとして読む。
 * @observation 殻の参照先・構造、JSの描画入口、CSSの書体指定。
 * @oracle 殻は`/workbench.css`と`/assets/workbench-client.js`だけを参照し、JSはcreateRootで描画しhydrateRootを使わない。
 * @cleanup N/A: ファイルを読むだけ。
 * @boundary ERB-IT-021=Direct Boundary: Vite Build Artifact→Server固定Route。Server配信の試験は偽の配布物を使う。
 */
test("Workbenchの配布物はServerの固定Routeと描画入口を前提にする", () => {
  const distribution = path.join(packageRoot, "dist", "client");
  const shell = readFileSync(path.join(distribution, "index.html"), "utf8");
  assert.match(shell, /<title>CRDD Workbench<\/title>/u);
  assert.match(shell, /data-workbench-react-root/u);
  assert.match(
    shell,
    /<script\b(?=[^>]*\btype="module")[^>]*\bsrc="\/assets\/workbench-client\.js"[^>]*><\/script>/u,
  );
  assert.match(
    shell,
    /<link\b(?=[^>]*\brel="stylesheet")[^>]*\bhref="\/workbench\.css"[^>]*>/u,
  );
  assert.match(shell, /aria-live="polite"/u);
  assert.match(shell, /Workbenchを読み込んでいます。/u);
  const client = readFileSync(
    path.join(distribution, "assets", "workbench-client.js"),
    "utf8",
  );
  assert.match(client, /createRoot/u);
  assert.doesNotMatch(client, /hydrateRoot/u);
  assert.match(
    readFileSync(path.join(distribution, "workbench.css"), "utf8"),
    /Noto Sans CJK JP/u,
  );
});
