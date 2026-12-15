/**
 * 単一CLI受付と既存三モードの搬送を検証する。
 *
 * @packageDocumentation
 * @responsibility 選択・flag除去・呼出し回数・例外伝播と非公開入口を固定する。
 * @trace RCM-UT-001
 * @trace RCM-UT-002
 * @level UT
 * @scope cli、command、dispatch
 * @boundary RCM-UT-001=N/A: 実受付の同期呼出し。 / RCM-UT-002=N/A: 同期例外伝播と、binを子Processで起動する接続確認。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runCheckerCommand } from "../../../src/cli/command.ts";

/**
 * 三モードの選択とmode flagの除去を公開受付の結果から検証する。
 *
 * @responsibility 旧binの優先順・反復flag除去・元配列不変を、各実処理が返す拒否codeで確認する。
 * @trace RCM-UT-001
 * @precondition 実在しないRootと、Root観測前または観測直後に拒否される入力だけを使う。
 * @stimulus 通常・各mode・位置違い・反復・両指定を`runCheckerCommand`へ渡す。
 * @observation 標準出力・エラー出力・終了値と、要求の引数配列を取得する。
 * @oracle 選んだモード固有の拒否文言と終了値が一件だけ返る。mode flagが残ると別の拒否になるため、除去と優先順を区別できる。元配列は変わらない。
 * @cleanup N/A: 実在しないRootだけを渡し、File・Processを作成しない。
 * @boundary RCM-UT-001=N/A: Process内の同期呼出しである。
 */
test("CLI受付は旧binの三モードとflag処理を維持する", () => {
  const absentRoot = fileURLToPath(
    new URL("./absent-checker-root/", import.meta.url),
  );
  assert.equal(fs.existsSync(absentRoot), false);
  const cases = [
    {
      arguments: ["--unexpected"],
      exitCode: 2,
      error: "Unknown option: --unexpected\n",
    },
    {
      arguments: ["--semantic"],
      exitCode: 64,
      error: "semantic_architecture_required\n",
    },
    {
      arguments: ["--root", absentRoot, "--semantic"],
      exitCode: 64,
      error: "semantic_architecture_required\n",
    },
    {
      arguments: ["--semantic", "--semantic"],
      exitCode: 64,
      error: "semantic_architecture_required\n",
    },
    {
      arguments: [
        "--semantic",
        "--architecture",
        "x=y.md",
        "--root",
        absentRoot,
      ],
      exitCode: 2,
      error: "semantic_coverage_repository_root_unverified\n",
    },
    {
      arguments: ["--test-catalog", "--root", absentRoot],
      exitCode: 2,
      error: "test_catalog_repository_root_unverified\n",
    },
    {
      arguments: ["--test-catalog", "--test-catalog", "--root", absentRoot],
      exitCode: 2,
      error: "test_catalog_repository_root_unverified\n",
    },
    {
      arguments: ["--semantic", "--test-catalog", "--root", absentRoot],
      exitCode: 64,
      error: "test_catalog_arguments_invalid\n",
    },
    {
      arguments: ["--test-catalog", "--semantic", "--root", absentRoot],
      exitCode: 64,
      error: "test_catalog_arguments_invalid\n",
    },
  ];
  for (const entry of cases) {
    const commandArguments = Object.freeze([...entry.arguments]);
    let output = "";
    let error = "";
    const result = runCheckerCommand({
      arguments: commandArguments,
      cwd: absentRoot,
      writeOutput: (value) => {
        output += value;
      },
      writeError: (value) => {
        error += value;
      },
    });
    assert.deepEqual(
      [result.exitCode, error, output],
      [entry.exitCode, entry.error, ""],
      entry.arguments.join(" "),
    );
    assert.deepEqual(commandArguments, entry.arguments);
  }
});

/**
 * 実処理の拒否と出力失敗を受付が上書きしないことを検証する。
 *
 * @responsibility 両mode・不明引数の既存終了値とcallback例外を確認する。
 * @trace RCM-UT-002
 * @precondition Root観測前に拒否される入力だけを使う。
 * @stimulus 実受付へ不正入力と失敗する出力先を渡す。
 * @observation 出力・終了値・例外を取得する。
 * @oracle 固定エラーと終了値を維持し、例外を成功へ丸めない。
 * @cleanup N/A: 外部資源を作成しない。
 * @boundary RCM-UT-002=N/A: 受付と引数拒否の同期計算である。
 */
test("CLI受付は既存の不正入力と出力例外を保持する", () => {
  for (const [commandArguments, code, expected] of [
    [["--semantic", "--test-catalog"], 64, "test_catalog_arguments_invalid\n"],
    [["--semantic", "--unexpected"], 64, "semantic_arguments_invalid\n"],
    [["--unexpected"], 2, "Unknown option: --unexpected\n"],
  ] as const) {
    let error = "";
    const result = runCheckerCommand({
      arguments: commandArguments,
      cwd: "unused",
      writeOutput: () => assert.fail("unexpected output"),
      writeError: (value) => {
        error += value;
      },
    });
    assert.equal(result.exitCode, code);
    assert.equal(error, expected);
  }
  const failure = new Error("synthetic_output_failure");
  assert.throws(
    () =>
      runCheckerCommand({
        arguments: ["--semantic", "--unexpected"],
        cwd: "unused",
        writeOutput: () => {},
        writeError: () => {
          throw failure;
        },
      }),
    (error) => error === failure,
  );
});

/**
 * binがargv・標準出力・終了値を単一受付へ接続することを子Processで検証する。
 *
 * @responsibility Process接続をbinだけが持ち、受付の拒否を標準エラーと終了値へ変えずに搬送することを確認する。
 * @trace RCM-UT-002
 * @precondition 自Packageの`bin/checker.ts`を同じNodeで起動できる。
 * @stimulus Root観測前に拒否される引数で、binを子Processとして二回起動する。
 * @observation 子Processの終了値・signal・標準出力・標準エラー。
 * @oracle 文書検査は`Unknown option`で終了2、Semanticは`semantic_arguments_invalid`で終了64。標準出力は空で、signal終了はない。
 * @cleanup spawnSyncの完了で子Processは終了済み。File・一時Directoryを作らない。
 * @boundary RCM-UT-002=Direct Boundary: 子Process→bin→単一受付
 */
test("Host Process: binは引数・標準エラー・終了値を単一受付へ接続する", () => {
  const bin = fileURLToPath(
    new URL("../../../bin/checker.ts", import.meta.url),
  );
  for (const [commandArguments, exitCode, error] of [
    [["--unexpected"], 2, "Unknown option: --unexpected\n"],
    [["--semantic", "--unexpected"], 64, "semantic_arguments_invalid\n"],
  ] as const) {
    const child = spawnSync(process.execPath, [bin, ...commandArguments], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(child.error, undefined);
    assert.deepEqual(
      [child.status, child.signal, child.stdout, child.stderr],
      [exitCode, null, "", error],
    );
  }
});
