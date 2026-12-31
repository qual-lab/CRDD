/**
 * Workbench の設計の試験の入口。
 *
 * @responsibility この製品が持つ試験のうち、正式な定義と生成物を確かめるものを、対象（ui は部品・画面そのもの、journeys は画面をまたぐ操作と遷移）とレベルに分けて示し、選んだ範囲を動かす。実行の管理は Design System Builder のものを使う。
 * @trace ARCH-000012
 */
import { resolve } from "node:path";
import { runTests } from "../../design-system-builder/scripts/run-tests.ts";

process.exitCode = await runTests(
  {
    home: resolve(import.meta.dirname, ".."),
    groups: {
      "ui:integration": ["tests/ui/integration/*.test.ts"],
      "ui:system": ["tests/ui/system/*.test.ts"],
      "ui:sweep": ["tests/ui/integration/sweep/*.test.ts"],
      "journeys:integration": ["tests/integration/journeys/*.test.ts"],
      "journeys:system": ["tests/system/journeys/*.test.ts"],
    },
    all: ["tests/ui/**/*.test.ts", "tests/*/journeys/**/*.test.ts"],
  },
  process.argv.slice(2),
);
