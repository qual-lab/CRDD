/**
 * coordinator自身の回帰入口を確認する。
 * @packageDocumentation
 * @responsibility パッケージ固有の入口を確認する。接頭辞と実際の試験登録の照合はCheckerが担う。
 * @trace CQS-IT-011
 * @level IT
 * @scope package.jsonの実行入口。
 * @boundary CQS-IT-011=Direct Boundary: package.jsonの回帰入口。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("パッケージ固有の回帰入口を維持する", () => {
  const manifest = JSON.parse(
    fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  ) as { scripts?: Record<string, string> };
  const scripts = manifest.scripts ?? {};
  assert.equal(scripts.test, "npm run check && npm run test:run");
  assert.equal(scripts["test:run"], "npm run test:portable");
  assert.match(
    scripts["test:portable"] ?? "",
    / \.\/tests\/unit\/\*\*\/\*\.test\.ts \.\/tests\/integration\/\*\.test\.ts \.\/tests\/system\/\*\.test\.ts$/u,
  );
  assert.equal(
    scripts.check,
    "npm run format:check && npm run typecheck && npm run lint",
  );
});
