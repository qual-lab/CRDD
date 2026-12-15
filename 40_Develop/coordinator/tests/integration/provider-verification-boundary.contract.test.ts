/**
 * Executorと上位の保存・検証接続を確認する。
 * @responsibility 単段Hostの構成と検証ToolのSource・Symbol接続を照合する。
 * @trace ERB-IT-004
 * @level IT
 * @boundary Sourceの読取りのみ。実AI・Docker・保存物は操作しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

/**
 * 本番SourceのOwner境界を検査する。
 * @responsibility 逆依存・二重観測Owner・生状態の公開を防ぐ。
 * @trace ERB-IT-004
 * @precondition Sourceだけを読む。
 * @stimulus Executor閉包とCoordinatorの保存三利用側を照合する。
 * @observation import経路と固定Factoryの生成箇所。
 * @oracle Coordinator逆依存なし、Host側Factory一回、保存利用側からExecutor逆照会なし。
 * @cleanup N/A: Source読取りのみ。
 * @boundary Source依存の契約。動的資源不存在の証明には使わない。
 */
test("固定Host接続は一つであり保存利用側はExecutorへ逆照会しない", () => {
  const coordinatorSource = new URL("../../src/", import.meta.url);
  const composition = fs.readFileSync(
    new URL("lifecycle/selection.ts", coordinatorSource),
    "utf8",
  );
  assert.equal([...composition.matchAll(/createExecutor\(/g)].length, 1);
  const attempt = fs.readFileSync(
    new URL("lifecycle/workspace.ts", coordinatorSource),
    "utf8",
  );
  assert.match(attempt, /\bprepareProviderAttempt\(/u);
  assert.doesNotMatch(attempt, /\bcreateExecutor\(/u);
  for (const file of fs.readdirSync(coordinatorSource, { recursive: true })) {
    if (typeof file !== "string" || !file.endsWith(".ts")) continue;
    const source = fs.readFileSync(
      new URL(file.replaceAll("\\", "/"), coordinatorSource),
      "utf8",
    );
    assert.doesNotMatch(
      source,
      /(?:from\s*|import\s*\()["'][^"']*executor\/src\/(?!index\.ts["'])/,
      file,
    );
    assert.doesNotMatch(
      source,
      /from\s+["'][^"']*provider-executor\.ts["']/,
      file,
    );
  }
  // 元の終了観測のOwnerと、保存が実行制御を逆参照しないことを確認する。
  for (const name of [
    "lifecycle/host.ts",
    "lifecycle/environment.ts",
    "lifecycle/workspace.ts",
  ]) {
    const source = fs.readFileSync(new URL(name, coordinatorSource), "utf8");
    assert.doesNotMatch(source, /createProviderObservationOwner/);
    if (name === "lifecycle/host.ts")
      assert.doesNotMatch(source, /from\s+["']\.\/workspace\.ts["']/);
    if (name === "lifecycle/environment.ts")
      assert.doesNotMatch(source, /from\s+["']\.\/workspace\.ts["']/);
    for (const symbol of [
      "verifyDockerProviderSubmissionNotice",
      "verifyDockerUnissuedNotice",
      "borrowDockerTerminalObservations",
      "verifyDockerCleanupOutcome",
    ]) {
      assert.doesNotMatch(
        source,
        new RegExp(`export (?:function|const) ${symbol}\\b`),
      );
    }
  }
});
/** 実AI用Toolは製品公開入口だけを実行経路とし、管理情報は現存Sourceへ接続する。 @trace ERB-IT-004 */
test("実試験ToolとSymbol管理情報は現行Sourceへ接続する", () => {
  for (const [toolPath, expectedFixtures] of [
    [
      "../system/manual/verify-provider-real.ts",
      ["task-trial.ts", "provider-diagnostic.ts", "task-trial.ts"],
    ],
    ["../support/provider-attempt-host.ts", []],
  ] as const) {
    const source = fs.readFileSync(new URL(toolPath, import.meta.url), "utf8");
    assert.doesNotMatch(
      source,
      /executor-test|createDockerIsolationRuntime|startDockerCommandSessionCandidate/,
    );
    const fixtureImports = [
      ...source.matchAll(
        /["'](?:\.\.\/)+executor\/tests\/support\/([^"']+)["']/gu,
      ),
    ].map((match) => match[1]);
    assert.deepEqual(fixtureImports, expectedFixtures);
    assert.doesNotMatch(
      source,
      /(?:\.\.\/)+(?!executor\/)[a-z-]+\/tests\/support\//u,
    );
  }
  const host = fs.readFileSync(
    new URL("../support/provider-attempt-host.ts", import.meta.url),
    "utf8",
  );
  assert.match(host, /createExecutor\(request,/);
  assert.doesNotMatch(host, /acquireLock/);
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
      `coordinator:${symbol.symbolId}`,
    );
  }
});
