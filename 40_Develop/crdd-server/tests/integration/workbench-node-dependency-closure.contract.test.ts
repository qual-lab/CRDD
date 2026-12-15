/**
 * Workbench Node RuntimeのBrowser依存閉包試験。
 *
 * @packageDocumentation
 * @responsibility Node入口から到達するServer自身のTypeScript依存と、下流の公開入口から実際に読み込まれるModuleを観測し、Browser React実装がServer Runtimeへ混入しないことを検証する。
 * @trace ERB-IT-021
 * @level IT
 * @scope workbench、node-runtime、dependency-closure、public-entry
 * @boundary ERB-IT-021=Direct Boundary: Workbench Node Entrypoint→Server自身のSource Graphと下流公開入口の実読込み
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const packageRoot = path.resolve(import.meta.dirname, "../..");
const repositoryRoot = path.resolve(packageRoot, "../..");

/**
 * Import／Export宣言がRuntime valueを搬送するか判定する。
 *
 * @responsibility type-only宣言を実行時依存へ数えず、default・namespace・value named importを識別する。
 * @trace ERB-IT-021
 * @input Import／Export宣言のmodule clause文字列を受け取る。
 * @returns Runtime value依存ならtrueを返す。
 * @precondition clauseは閉じた宣言Patternから抽出済みである。
 * @stimulus module clauseのRuntime value有無を判定する。
 * @observation value宣言かtype-only宣言かのbooleanを取得する。
 * @oracle Node依存Graphへ型参照だけの辺を追加しない。
 * @cleanup N/A: 文字列だけを同期判定する。
 * @postcondition type-only named集合はfalse、star exportとvalue宣言はtrueになる。
 * @effect N/A: Syntax Treeだけを読む。
 * @failure N/A: 閉じたSyntax種別だけを処理する。
 * @invariant 型参照をNode Runtime依存へ昇格しない。
 * @boundary TypeScript宣言文字列とRuntime依存Graphの境界。
 * @security Source本文を試験結果へ出力しない。
 * @concurrency N/A: 同期純粋判定である。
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
 * 一SourceのRuntime module参照を抽出する。
 *
 * @responsibility 静的Import、再Exportおよび文字列Literalのdynamic importを同じ参照集合へ閉じる。
 * @trace ERB-IT-021
 * @input TypeScript／TSX Source File Pathを受け取る。
 * @returns Runtime valueとして到達するmodule specifier集合を返す。
 * @precondition filePathはWorkbench package内の通常Sourceである。
 * @stimulus SourceのImportとExport宣言を抽出する。
 * @observation Runtime module specifierの重複しない集合を取得する。
 * @oracle 非Literal依存を閉じた依存へ推測せず拒否する。
 * @cleanup N/A: Sourceを読み取るだけである。
 * @postcondition type-only宣言を含まず、同一specifierを重複しない。
 * @effect Source Fileを読取る。
 * @failure 非Literal dynamic importまたは閉じない宣言は試験を例外終了する。
 * @invariant dynamic importの非Literal入力を安全なLocal依存として推測しない。
 * @boundary Workbench SourceとDependency Graph試験の境界。
 * @security Source本文を返さない。
 * @concurrency N/A: 一Fileを同期読取りする。
 */
function runtimeSpecifiers(
  filePath: string,
  includeDeferred = true,
): readonly string[] {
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
  if (includeDeferred)
    for (const match of literalDynamicImports) found.add(match[1] ?? "");
  return Object.freeze([...found]);
}

/**
 * 相対module specifierをServer自身のSource Pathへ解決する。
 *
 * @responsibility Node入口のLocal TypeScript依存だけを再帰対象へ変換する。
 * @trace ERB-IT-021
 * @input importerと相対module specifierを受け取る。
 * @returns 正規化済み絶対Source Pathを返す。
 * @precondition specifierは相対Pathで始まり、拡張子付きである。
 * @postcondition 解決PathはServerパッケージ内に留まる。
 * @effect N/A: Path文字列だけを変換する。
 * @failure Package越境または拡張子なしを例外で拒否する。
 * @invariant Node built-inと外部packageをLocal Sourceへ推測しない。
 * @boundary Module SpecifierとFilesystem Source Identityの境界。
 * @security Package Root越境を拒否する。
 * @concurrency N/A: 同期純粋変換である。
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
 * Server自身が宣言した本番依存の公開名だけを下流として受け付ける。
 * @trace ERB-IT-021
 * @input 公開名のspecifier。
 * @returns 本番依存の公開名ならtrue。下流の内部Sourceやmanifestは読まない。
 * @failure `@qual-lab`の未宣言依存・開発依存は試験失敗にする。
 */
function isDeclaredDownstream(specifier: string): boolean {
  const match = /^(@qual-lab\/crdd-([a-z-]+))(\/[^?#]+)?$/u.exec(specifier);
  if (!match) return false;
  const [, name, suffix] = match;
  assert.ok(name && suffix);
  const manifest = JSON.parse(
    readFileSync(path.join(packageRoot, "package.json"), "utf8"),
  );
  assert.equal(manifest.dependencies?.[name], `file:../${suffix}`, specifier);
  return true;
}

/**
 * 新品の子ProcessでModuleを読み込み、解決されたURLと指定子を記録する。
 * @responsibility 下流の内部Sourceを読まず、公開入口から実際に読み込まれるModuleだけを観測する。
 * @trace ERB-IT-021
 * @input 読み込むURLまたは公開名の一覧。
 * @returns 解決された指定子とURLの組。
 * @cleanup 子Processの終了を確認する。Serverは起動しない。
 */
function observeLoadedModules(
  entries: readonly string[],
): readonly Readonly<{ specifier: string; url: string }>[] {
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import {registerHooks} from 'node:module';
       const seen=[];
       registerHooks({resolve(s,c,next){const r=next(s,c);seen.push({specifier:s,url:r.url});return r;}});
       for (const entry of ${JSON.stringify(entries)}) await import(entry);
       process.stdout.write(JSON.stringify(seen));`,
    ],
    {
      cwd: packageRoot,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60_000,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  assert.equal(child.error, undefined);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

/**
 * Node Server入口がBrowser React valueをRuntime依存に含めないことを検証する。
 *
 * @responsibility 純粋CSRの配布閉包を、Server自身のSource Graphと下流公開入口の実読込みで反証する。
 * @trace ERB-IT-021
 * @precondition Node入口とLocal TypeScript Sourceが現在のpackageに存在する。
 * @stimulus CLI入口からServer自身のRuntime value import／exportを再帰走査し、到達した本番依存の公開入口と内部HTTP起動を新品子Processで読み込む。
 * @observation 到達Source集合、外部module specifier、子Processで解決されたURL。
 * @oracle Serverへ到達する一方、画面パッケージ・TSX・React valueへは到達せず、CLI入口の読取りは管理CLI・Coordinator・Executorを、内部HTTP起動はMCP・OAuthを先行ロードしない。
 * @cleanup 子Processの終了を確認する。Sourceは読取るだけである。
 * @boundary ERB-IT-021=Direct Boundary: Workbench Node Entrypoint→Server Source Graph＋下流公開入口の実読込み。下流の内部Sourceは各パッケージの試験が所有する。
 */
test("Workbench Node RuntimeはBrowser React value依存へ到達しない", () => {
  const entry = path.join(packageRoot, "bin", "crdd-server.ts");
  const coordinatorEntry = import.meta.resolve("@qual-lab/crdd-coordinator");
  const pending = [entry];
  const visited = new Set<string>();
  const external = new Set<string>();
  const downstream = new Set<string>();
  while (pending.length > 0) {
    const current = pending.pop();
    assert.ok(current);
    if (visited.has(current)) continue;
    visited.add(current);
    for (const specifier of runtimeSpecifiers(current)) {
      if (specifier.startsWith(".")) {
        pending.push(resolveLocalSource(current, specifier));
      } else if (isDeclaredDownstream(specifier)) downstream.add(specifier);
      else external.add(specifier);
    }
  }
  assert.ok(visited.has(path.join(packageRoot, "src", "cli", "command.ts")));
  assert.ok(visited.has(path.join(packageRoot, "src", "app.ts")));
  assert.ok(downstream.has("@qual-lab/crdd-coordinator"));
  // 起動前のCLI読込みを、下流パッケージを明示して読む上流の検査と分けて観測する。
  const cliEntry = pathToFileURL(
    path.join(packageRoot, "src", "cli", "command.ts"),
  ).href;
  const deferred = new Set([
    coordinatorEntry,
    import.meta.resolve("@qual-lab/crdd-executor"),
    pathToFileURL(path.join(packageRoot, "src", "cli", "admin.ts")).href,
  ]);
  const loadedByCli = observeLoadedModules([cliEntry]);
  for (const { url } of loadedByCli)
    assert.equal(deferred.has(url), false, `cli_import_must_not_load_${url}`);
  const loaded = observeLoadedModules([...downstream].sort());
  assert.ok(loaded.some(({ url }) => url === coordinatorEntry));
  const workbenchUi = pathToFileURL(
    path.join(repositoryRoot, "40_Develop", "workbench-ui"),
  ).href;
  for (const { specifier, url } of [...loadedByCli, ...loaded]) {
    assert.ok(
      url !== workbenchUi && !url.startsWith(`${workbenchUi}/`),
      "server_has_no_ui_runtime_dependency",
    );
    assert.ok(!url.endsWith(".tsx"), url);
    assert.ok(!/^react(?:\/|$)/u.test(specifier), specifier);
  }
  assert.equal(
    [...visited].some((value) => value.endsWith(".tsx")),
    false,
  );
  assert.equal(
    [...external].some((specifier) => /^react(?:\/|$)/u.test(specifier)),
    false,
  );
  const eager = new Set<string>();
  const sharedOAuth = new Set(
    ["mcp-oauth.ts", "mcp-oauth-store.ts"].map((name) =>
      path.join(packageRoot, "src", "session", name),
    ),
  );
  const isEagerMcp = (file: string) =>
    path.dirname(file) === path.join(packageRoot, "src", "transport") &&
    /^(?:mcp(?:-|\.ts$)|tools-)/u.test(path.basename(file));
  const isEagerForbiddenPackage = (specifier: string) =>
    specifier.startsWith("@modelcontextprotocol/") ||
    /^(?:openid-client|oidc-provider)(?:\/|$)/u.test(specifier);
  // 統合CLIから分離した内部HTTP起動は、MCPを先行ロードしない。
  pending.push(path.join(packageRoot, "src", "app.ts"));
  while (pending.length > 0) {
    const current = pending.pop();
    assert.ok(current);
    if (eager.has(current)) continue;
    eager.add(current);
    assert.ok(
      !sharedOAuth.has(current),
      "standalone_http_must_not_eagerly_load_oauth",
    );
    assert.ok(
      !isEagerMcp(current),
      "standalone_http_must_not_eagerly_load_mcp",
    );
    for (const specifier of runtimeSpecifiers(current, false)) {
      if (specifier.startsWith("."))
        pending.push(resolveLocalSource(current, specifier));
      else if (!isDeclaredDownstream(specifier))
        assert.ok(
          !isEagerForbiddenPackage(specifier),
          `standalone_http_must_not_eagerly_load_${specifier}`,
        );
    }
  }
  // 下流の公開入口を経由する先行ロードは、内部Sourceを読まずに子Processの実読込みで観測する。
  for (const { specifier, url } of observeLoadedModules([
    pathToFileURL(path.join(packageRoot, "src", "app.ts")).href,
  ])) {
    assert.ok(
      !isEagerForbiddenPackage(specifier),
      `standalone_http_must_not_eagerly_load_${specifier}`,
    );
    if (!url.startsWith("file:")) continue;
    const file = fileURLToPath(url);
    assert.ok(
      !sharedOAuth.has(file),
      "standalone_http_must_not_eagerly_load_oauth",
    );
    assert.ok(!isEagerMcp(file), "standalone_http_must_not_eagerly_load_mcp");
  }
  const transport = path.join(packageRoot, "src", "transport");
  const mcpCore = path.join(transport, "mcp.ts");
  const mcpWireEntries = ["mcp-http.ts", "mcp-stdio.ts"].map((name) =>
    path.join(transport, name),
  );
  const restEntries = ["http.ts", "openapi.ts"].map((name) =>
    path.join(transport, name),
  );
  const serverSource = `${path.join(packageRoot, "src")}${path.sep}`;
  // MCPはカタログやサービスを経由してもREST受付・Swaggerを読み込まない。
  for (const entry of [mcpCore, ...mcpWireEntries]) {
    assert.ok(visited.has(entry), path.basename(entry));
    const lowerSources = [entry];
    const visitedSources = new Set<string>();
    for (
      let current = lowerSources.pop();
      current !== undefined;
      current = lowerSources.pop()
    ) {
      if (visitedSources.has(current)) continue;
      visitedSources.add(current);
      for (const specifier of runtimeSpecifiers(current)) {
        assert.ok(!/^swagger-ui-dist(?:\/|$)/u.test(specifier), specifier);
        if (!specifier.startsWith(".")) continue;
        const resolved = resolveLocalSource(current, specifier);
        assert.ok(!mcpWireEntries.includes(resolved), path.basename(resolved));
        assert.ok(!restEntries.includes(resolved), path.basename(resolved));
        if (resolved.startsWith(serverSource)) lowerSources.push(resolved);
      }
    }
    assert.ok(visitedSources.has(mcpCore));
  }
});

/** @trace ERB-IT-021 パッケージはCLIと型だけを公開し、実装の直接解決を拒否する。 */
test("Serverの公開入口はCLIとクライアント向け型だけに限る", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(packageRoot, "package.json"), "utf8"),
  );
  assert.deepEqual(manifest.exports, {
    ".": { types: "./src/index.ts" },
    "./cli": "./bin/crdd-server.ts",
  });
  assert.equal(
    fileURLToPath(import.meta.resolve("@qual-lab/crdd-server/cli")),
    path.join(packageRoot, "bin", "crdd-server.ts"),
  );
  for (const suffix of ["", "/api", "/mcp", "/src/app.ts", "/src/index.ts"]) {
    assert.throws(() => import.meta.resolve(`@qual-lab/crdd-server${suffix}`), {
      code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
    });
  }
  const types = readFileSync(path.join(packageRoot, "src/index.ts"), "utf8");
  const declarations = types.replace(/\/\*[\s\S]*?\*\//gu, "");
  const namedTypeExports =
    /export type\s*\{([^}]+)\}\s*from\s*"(?:\.\/[^"]+\.ts|@qual-lab\/crdd-(?:coordinator|execution-model))"\s*;/gsu;
  assert.equal(declarations.replace(namedTypeExports, "").trim(), "");
  assert.deepEqual(
    [...declarations.matchAll(namedTypeExports)]
      .flatMap(([, names]) => (names ?? "").split(","))
      .map((name) => name.trim())
      .filter(Boolean)
      .sort(),
    [
      "AiHistoryAttempt",
      "AiHistoryPage",
      "AiHistoryStage",
      "AiSelectionResourceResponse",
      "AiSelectionView",
      "ManagementResult",
      "ManagementView",
      "MilestoneReleasePlan",
      "OwnerArtifactCatalog",
      "ProjectPageResponse",
      "RegisteredWorkspaceChanges",
      "RegisteredWorkspaceDiff",
      "RegisteredWorkspaceTree",
      "ServerViewResponse",
      "WorkAttemptReviewDetails",
      "WorkHistoryEntry",
      "WorkHistoryPage",
      "WorkObjectivePage",
      "WorkObjectiveProgress",
      "WorkTaskPage",
      "WorkbenchHttpRoute",
      "WorkspaceGitStatus",
      "WorkspaceStagingDiffResponse",
    ],
  );
  assert.match(
    stripTypeScriptTypes(types)
      .replace(/\/\*[\s\S]*?\*\//gu, "")
      .trim(),
    /^(?:export\s*\{\s*\};?)?$/u,
  );
});
