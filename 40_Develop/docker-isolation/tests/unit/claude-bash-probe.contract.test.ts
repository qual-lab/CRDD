/**
 * ClaudeのBash隔離の対照試験器を、隔離を起動せずに検証する。
 * @packageDocumentation
 * @responsibility ホスト段階からPythonの既存回帰試験を実行し、不在と試験失敗を区別する。
 * @trace ERB-UT-043
 * @level UT
 * @scope 代役による対照試験器の判定と結果の投影。
 * @boundary ローカルPythonの子プロセスのみ。実Docker・実AI・ネットワーク通信は使わない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { resolveHostTestPython } from "../support/host-python.ts";

test("Host Process: Claude Bash隔離の対照試験器は欠測を合格にしない", (context) => {
  const python = resolveHostTestPython();
  if (!python) return context.skip("Python が見つからないため未実施");

  const result = spawnSync(
    python,
    ["-I", "-B", path.join(import.meta.dirname, "test_claude_bash_probe.py")],
    {
      env: { SystemRoot: process.env.SystemRoot },
      encoding: "utf8",
      timeout: 10_000,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
});
