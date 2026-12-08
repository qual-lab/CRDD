/**
 * coordinator:unit:development-provider-measurementの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility 残すソース照会と、旧CLIを起動した計測経路の撤去を確認する。
 * @trace PPR-UT-006
 * @level UT
 * @scope development、provider、measurement
 * @boundary PPR-UT-006=Sourceからソース照会とCLI実行経路が分離されていることを確認する。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { observeDevelopmentSource } from "../../scripts/benchmark.ts";

test("開発計測のソース照会を残し、旧Task CLIを開始しない", () => {
  const source = fs.readFileSync(
    new URL("../../scripts/benchmark.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /--describe-source/u);
  assert.doesNotMatch(
    source,
    /executeLocalTask|runDevelopmentProviderMeasurement|runTaskCommand/u,
  );
  const observation = observeDevelopmentSource();
  assert.ok(observation);
  assert.match(observation.sourceSha256, /^[a-f0-9]{64}$/u);
  assert.ok(observation.fileCount > 0);
});
