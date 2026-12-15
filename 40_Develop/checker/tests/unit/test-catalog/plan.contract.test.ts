/**
 * 回帰計画の段階順・実施条件と変更パスの検査を確認する。
 * @packageDocumentation
 * @responsibility 選定済み試験から実施条件を失わず計画を組み立て、不正な入力パスを拒否することを確認する。
 * @trace CQS-UT-010
 * @level UT
 * @scope 段階計画、変更パス
 * @boundary CQS-UT-010=N/A: 固定入力の同期計算のみ。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRegressionStagePlan,
  normalizeExplicitChangedPaths,
} from "../../../src/test-catalog/plan.ts";

/**
 * 人間確認とWindows専用条件の段階を計画へ保持する。
 * @responsibility 順序を返すことと起動を区別する。
 * @trace CQS-UT-010
 * @precondition Windows固有の自動試験、人間操作、別の負荷計画を組み合わせる。
 * @stimulus 段階計画を構築する。
 * @observation 段階順と条件。
 * @oracle Windows専用と手動UATを明示する。
 * @cleanup N/A: 局所計算のみ。
 * @boundary N/A: Process内計算。
 */
test("計画は段階順と人間確認を保ち起動機構を必要としない", () => {
  const plan = buildRegressionStagePlan(
    [
      {
        owner: "checker",
        level: "integration",
        path: "sample.ts",
        executionProfiles: ["windows_only"],
      },
      {
        owner: "checker",
        level: "system",
        path: "system.ts",
        executionProfiles: ["windows_only"],
      },
      {
        owner: "checker",
        level: "system",
        path: "manual-system.ts",
        humanInput: true,
        executionProfiles: ["windows_only"],
      },
      {
        owner: "checker",
        level: "acceptance",
        path: "human.ts",
        humanInput: true,
        executionProfiles: ["windows_only"],
      },
      {
        owner: "checker",
        level: "performance",
        path: "load.ts",
        executionProfiles: ["windows_only"],
      },
    ],
    ["sample.ts"],
    true,
  );
  assert.deepEqual(
    plan.map((entry) => entry.stage),
    ["static", "unit", "integration", "windows_only", "system", "acceptance"],
  );
  assert.deepEqual(
    plan.find((entry) => entry.stage === "windows_only")?.selected,
    ["sample.ts", "system.ts"],
  );
  assert.deepEqual(plan.find((entry) => entry.stage === "system")?.selected, [
    "system.ts",
    "manual-system.ts",
  ]);
  assert.equal(plan.at(-1)?.execution, "human_input_required");
  for (const invalid of ["../x", "C:/x", "/x", "./x", "x\\y", "x//y", "x/../y"])
    assert.throws(() => normalizeExplicitChangedPaths([invalid]));
  assert.deepEqual(normalizeExplicitChangedPaths(["a/b", "a/b"]), ["a/b"]);
});
