/**
 * coordinator:integration:test-execution-profileの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:test-execution-profileが所有する検証責務を実行する。
 * @trace CQS-IT-011
 * @level IT
 * @scope execution、profile
 * @boundary CQS-IT-011=Adjacent 1 Block: Test Catalog→Owner Runner
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const HOST_WINDOWS_PREFIX = "Host Windows:";
const portableTestDirectories = ["unit", "integration", "system"] as const;
const gateFiles = [
  {
    file: "integration/work-attempt-execution.contract.test.ts",
    prefixOccurrences: 2,
    expandedCases: 71,
    expansion: /test\("Host Windows:/,
  },
  {
    file: "integration/development-native-observation.integration.test.ts",
    prefixOccurrences: 1,
    expandedCases: 1,
    expansion: /test\("Host Windows:/,
  },
  {
    file: "integration/docker-effect-dispatch.contract.test.ts",
    prefixOccurrences: 2,
    expandedCases: 2,
    expansion: /test\("Host Windows:/,
  },
  {
    file: "integration/docker-probe-completion.contract.test.ts",
    prefixOccurrences: 3,
    expandedCases: 10,
    expansion:
      /for \(const mode of \["host", "docker", "docker-exit", "auth"\] as const\)/,
  },
  {
    file: "integration/docker-auth-create-closure.contract.test.ts",
    prefixOccurrences: 1,
    expandedCases: 1,
    expansion: /test\("Host Windows:/,
  },
  {
    file: "integration/host-recovery-record.contract.test.ts",
    prefixOccurrences: 2,
    expandedCases: 24,
    expansion: /for \(const \[scenario, absence\] of \[/,
  },
  {
    file: "integration/codex-executor-sandbox.integration.test.ts",
    prefixOccurrences: 1,
    expandedCases: 1,
    expansion: /test\("Host Windows:/,
  },
  {
    file: "integration/docker-process-controller.contract.test.ts",
    prefixOccurrences: 1,
    expandedCases: 2,
    expansion: /for \(const dockerCleanupConfirmed of \[true, false\]\)/,
  },
] as const;

const packageJson = JSON.parse(
  fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { scripts?: Record<string, string> };

/**
 * Source Headerを除いた実行Sourceを返す。
 *
 * @responsibility Test Source Header内の説明を実行Caseとして誤算入しない。
 * @trace CQS-IT-011
 * @precondition sourceはTypeScript Test Source全体である。
 * @stimulus block commentを除外する。
 * @observation 実行Sourceの文字列を返す。
 * @oracle Source Header内だけにある試験名が結果へ残らない。
 * @cleanup N/A: Filesystem資源を取得しない純粋な文字列変換である。
 * @boundary CQS-IT-011=Direct Boundary: coordinator Test Source→対象契約
 */
function executableTestSource(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//gu, "");
}

/** 現行Test Sourceの行頭登録だけを数え、補助文字列を除外する。
 * @responsibility ファイル発見と登録件数で同じ判定を用いる。
 * @trace CQS-IT-011
 * @precondition 現行の直接test呼出し形式を持つSourceを受け取る。
 * @observation block comment除去後の登録数を返す。
 * @oracle 引用符三形式と改行空白を許容し、任意のprefix文字列を数えない。
 * @boundary N/A: Source文字列の局所検査。動的展開数は既存の明示検査が所有する。
 */
function countHostTestRegistrations(source: string): number {
  return [
    ...executableTestSource(source).matchAll(
      /(?:^|\n)\s*test\(\s*["'`]Host Windows:/gu,
    ),
  ].length;
}

/**
 * 旧graph検査の別実行経路を残さない。
 * @responsibility 退役Scriptを任意検査aliasから再導入しない。
 * @trace CQS-IT-011
 * @precondition 現行package設定を読む。
 * @stimulus 旧aliasと通常checkを照合する。
 * @observation 旧aliasの不存在と現行checkの維持。
 * @oracle 通常の整形・型・lintを保持する。
 * @cleanup N/A: 読取りだけ。
 * @boundary 実行Profileの配置回帰。
 */
test("旧署名graphの任意実行入口を残さず通常checkを維持する", () => {
  const scripts = packageJson.scripts ?? {};
  for (const name of [
    "verification-tools:graph:check",
    "test:verification-tools",
    "runtime-capability-graph:check",
    "test:docker-isolation-distribution",
  ])
    assert.equal(scripts[name], undefined, name);
  assert.equal(
    scripts.check,
    "npm run format:check && npm run typecheck && npm run lint",
  );
});

/**
 * discoverGateFilesのTest準備責務を実行する。
 *
 * @responsibility discoverGateFilesがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace CQS-IT-011
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus discoverGateFilesを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary CQS-IT-011=Direct Boundary: coordinator Test Source→対象契約
 */
function discoverGateFiles(
  files: readonly string[],
  read: (file: string) => string,
) {
  return files.filter(
    (file) =>
      file !== "integration/test-execution-profile.contract.test.ts" &&
      countHostTestRegistrations(read(file)) > 0,
  );
}

/**
 * Portable試験とHost Windows試験は同じ実環境専用の閉集合を重複なく所有することを検証する。
 *
 * @responsibility Portable試験とHost Windows試験は同じ実環境専用の閉集合を重複なく所有するの合否判定を所有する。
 * @trace CQS-IT-011
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Portable試験とHost Windows試験は同じ実環境専用の閉集合を重複なく所有するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary CQS-IT-011=Direct Boundary: coordinator Test Source→対象契約
 */
test("Portable試験とHost Windows試験は同じ実環境専用の閉集合を重複なく所有する", () => {
  const scripts = packageJson.scripts ?? {};
  assert.equal(
    scripts["test:portable"],
    'node --experimental-test-module-mocks --test --test-concurrency=1 "--test-skip-pattern=^(Host Windows:|Windows Process Gate:)" ./tests/unit/**/*.test.ts ./tests/integration/*.test.ts ./tests/system/*.test.ts',
  );
  assert.equal(
    scripts["test:host-windows"],
    'node --experimental-test-module-mocks --test --test-concurrency=1 "--test-name-pattern=^Host Windows:" ./tests/integration/docker-effect-dispatch.contract.test.ts ./tests/integration/docker-probe-completion.contract.test.ts ./tests/integration/host-recovery-record.contract.test.ts ./tests/integration/codex-executor-sandbox.integration.test.ts ./tests/integration/docker-process-controller.contract.test.ts ./tests/integration/docker-auth-create-closure.contract.test.ts ./tests/integration/development-native-observation.integration.test.ts ./tests/integration/work-attempt-execution.contract.test.ts',
  );
  assert.equal(scripts.test, "npm run check && npm run test:run");
  assert.equal(scripts["test:run"], "npm run test:portable");
  assert.equal(
    scripts["test:all"],
    "npm run check && npm run test:run && npm run test:host-windows",
  );
  assert.doesNotMatch(scripts.test ?? "", /test:host-windows/);
  assert.doesNotMatch(scripts["test:run"] ?? "", /test:host-windows/);
  assert.doesNotMatch(scripts.test ?? "", /test-(?:skip|name)-pattern/);

  let gateCount = 0;
  const testsRoot = new URL("../", import.meta.url);
  const allTestFiles = portableTestDirectories.flatMap((directory) =>
    fs
      .readdirSync(new URL(`${directory}/`, testsRoot))
      .filter((file) => file.endsWith(".test.ts"))
      .map((file) => `${directory}/${file}`),
  );
  const allowedGateFiles = new Set(gateFiles.map(({ file }) => file));
  assert.equal(allowedGateFiles.size, gateFiles.length);
  const discoveredGateFiles = discoverGateFiles(allTestFiles, (file) =>
    fs.readFileSync(new URL(file, testsRoot), "utf8"),
  );
  assert.deepEqual(discoveredGateFiles.sort(), [...allowedGateFiles].sort());
  for (const {
    file,
    prefixOccurrences,
    expandedCases,
    expansion,
  } of gateFiles) {
    const source = fs.readFileSync(new URL(file, testsRoot), "utf8");
    const occurrences = countHostTestRegistrations(source);
    assert.equal(occurrences, prefixOccurrences, file);
    assert.match(source, expansion);
    if (file === "integration/work-attempt-execution.contract.test.ts") {
      const modes = source.match(
        /test\(\s*"Host Windows: 分割Taskの起動・取消・回収と終端保存を確認する"[\s\S]*?^\s*for \(const mode of \[([\s\S]*?)\] as const\) \{/mu,
      );
      assert.ok(modes);
      const names = [...(modes[1] ?? "").matchAll(/"([a-z_]+)"/gu)].map(
        (match) => match[1],
      );
      assert.equal(names.length + 1, expandedCases);
      assert.equal(new Set(names).size, names.length);
      for (const name of [
        "provider_nonzero",
        "cancel_receipt_late",
        "cancel_receipt_rejected",
        "cancel_termination_unknown",
        "cancel_cleanup_unknown",
        "process_cleanup_unknown",
        "handoff_cancel_during_queue_retry",
        "objective_advance_cancelled_during_record",
        "objective_advance_revoked_during_record",
        "start_readback_unconfirmed",
      ])
        assert.ok(names.includes(name), name);
    }
    if (file === "integration/host-recovery-record.contract.test.ts") {
      const cases = source.match(
        /^const probeScenarios = \[([\s\S]*?)\] as const;/mu,
      );
      assert.ok(cases);
      const names = [...(cases[1] ?? "").matchAll(/"([a-z_]+)"/gu)].map(
        (match) => match[1],
      );
      const absentCases = source.match(
        /^const absentBeforeCleanupScenarios = \[([\s\S]*?)\] as const satisfies/mu,
      );
      assert.ok(absentCases);
      const absent = [...(absentCases[1] ?? "").matchAll(/"([a-z_]+)"/gu)].map(
        (match) => match[1],
      );
      assert.deepEqual(absent, [
        "probe_cleanup_intent_refused",
        "probe_cleanup_intent_response_lost",
        "probe_cleanup_intent_authorization_lost",
      ]);
      for (const name of absent) {
        assert.ok(names.includes(name), name);
        names.push(`${name} (Root不在)`);
      }
      const interruptionModes = source.match(
        /for \(const \[mode, exit, children, confirmed, pending\] of \[([\s\S]*?)\] as const\) \{/u,
      );
      assert.ok(interruptionModes);
      const interrupted = [
        ...(interruptionModes[1] ?? "").matchAll(/\["([a-z_]+)",/gu),
      ].map((match) => match[1]);
      assert.deepEqual(interrupted, [
        "crash_after_root",
        "crash_after_child",
        "root_receipt_refused",
        "child_receipt_refused",
        "root_receipt_response_lost",
      ]);
      names.push(...interrupted);
      assert.equal(names.length, expandedCases);
      assert.equal(new Set(names).size, expandedCases);
    }
    if (file === "integration/docker-probe-completion.contract.test.ts") {
      const faults = source.match(
        /分割回復CLIはHost清掃の保存・物理処置・終端の境界を区別する"[\s\S]*?for \(const fault of \[([\s\S]*?)\] as const\)/u,
      );
      assert.ok(faults);
      assert.deepEqual(
        [...(faults[1] ?? "").matchAll(/"([^"]+)"/gu)].map((match) => match[1]),
        [
          "intent_blocked",
          "intent_saved",
          "host_removed",
          "host_relocated",
          "terminal_blocked",
        ],
      );
    }
    gateCount += expandedCases;
    assert.match(scripts["test:host-windows"] ?? "", new RegExp(file));
  }
  assert.equal(gateCount, 112);
});

/**
 * 未分類のHost Windows試験を別試験ファイルへ追加すると閉集合が不一致になるを検証する。
 *
 * @responsibility 未分類のHost Windows試験を別試験ファイルへ追加すると閉集合が不一致になるの合否判定を所有する。
 * @trace CQS-IT-011
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 未分類のHost Windows試験を別試験ファイルへ追加すると閉集合が不一致になるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary CQS-IT-011=Direct Boundary: coordinator Test Source→対象契約
 */
test("未分類のHost Windows試験を別試験ファイルへ追加すると閉集合が不一致になる", () => {
  const duplicated = [...gateFiles, gateFiles[0]];
  assert.throws(
    () =>
      assert.equal(
        new Set(duplicated.map(({ file }) => file)).size,
        duplicated.length,
      ),
    { code: "ERR_ASSERTION" },
  );
  const files = [
    "integration/test-execution-profile.contract.test.ts",
    ...gateFiles.map(({ file }) => file),
    "unit/unclassified-process.test.ts",
  ];
  const discoveredItems = discoverGateFiles(files, (file) =>
    file === "unit/unclassified-process.test.ts"
      ? `test("${HOST_WINDOWS_PREFIX} 未分類", () => {});`
      : "",
  );
  assert.deepEqual(discoveredItems, ["unit/unclassified-process.test.ts"]);
  assert.notDeepEqual(
    discoveredItems.sort(),
    gateFiles.map(({ file }) => file).sort(),
  );
});

/** Host名の補助文字列を実試験と誤認せず、実登録だけを発見する。
 * @trace CQS-IT-011
 * @boundary N/A: メモリ内Source文字列だけで反証する。
 */
test("Host分類は補助文字列・コメントを除き実test登録だけを数える", () => {
  const helpers = [
    'const prefix = "Host Windows:";',
    'if (name.startsWith("Host Windows:")) callback = fn;',
    '// test("Host Windows: comment", () => {});',
    '/* test("Host Windows: block", () => {}); */',
    "const sample = 'test(\"Host Windows: embedded\", () => {});';",
  ].join("\n");
  assert.equal(countHostTestRegistrations(helpers), 0);
  const registrations = [
    'test("Host Windows: double", () => {});',
    "  test('Host Windows: single', () => {});",
    "  test(`Host Windows: template`, () => {});",
    'test(\n  "Host Windows: multiline", () => {});',
  ].join("\n");
  assert.equal(countHostTestRegistrations(registrations), 4);
  assert.equal(countHostTestRegistrations(`${helpers}\n${registrations}`), 4);
  assert.deepEqual(
    discoverGateFiles(["helper.ts", "real.ts"], (file) =>
      file === "helper.ts" ? helpers : registrations,
    ),
    ["real.ts"],
  );
});
