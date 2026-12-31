/**
 * Builder の試験の入口。
 *
 * @responsibility Builder が持つ試験を、材料（generic は架空の定義だけ、official は正式な定義）とレベルに分けて示し、選んだ範囲を動かす。
 * @trace ARCH-000003
 */
import { resolve } from "node:path";
import { runTests } from "./run-tests.ts";

process.exitCode = await runTests(
  {
    home: resolve(import.meta.dirname, ".."),
    groups: {
      "generic:unit": ["tests/unit/*.test.ts"],
      "generic:integration": ["tests/integration/*.test.ts"],
      "generic:system": ["tests/system/*.test.ts"],
      "official:unit": ["tests/unit/official/*.test.ts"],
      "official:integration": ["tests/integration/official/*.test.ts"],
      "official:system": ["tests/system/official/*.test.ts"],
      "official:sweep": ["tests/system/official/sweep/*.test.ts"],
    },
    all: ["tests/**/*.test.ts"],
  },
  process.argv.slice(2),
);
