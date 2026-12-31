/**
 * @packageDocumentation
 * @responsibility 製品の部品・画面の試験が Builder から読む内側のファイルを、決めた範囲に留める。製品の実装は Builder を読まない。
 * @trace ERB-IT-051
 * @level IT
 * @scope workbench-ui から design-system-builder への参照
 * @boundary リポジトリ内のファイルの読取り
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

const home = resolve(import.meta.dirname, "../../..");
/** 試験の準備と実行の入口のほかに、値の計算と契約を確かめるために読むもの。増やすときは、設計書の「試験の持ち主と範囲」で理由を確かめる。 */
const allowed = [
  "scripts/run-tests.ts",
  "src/build/flow.ts",
  "src/contracts/attributes.ts",
  "src/contracts/must.ts",
  "src/contracts/notice.ts",
  "src/contracts/sample.ts",
  "src/contracts/token-types.ts",
  "src/registry/sources.ts",
  "src/registry/usage.ts",
  "src/renderers/web/behave.ts",
  "src/viewer/common/channel.ts",
];
/** 試験の補助の load で、名前を渡して読むもの。 */
const loaded = [
  "build/types",
  "contracts/attributes",
  "contracts/color",
  "contracts/evaluate",
  "contracts/json",
  "contracts/must",
  "contracts/series",
  "contracts/token-types",
  "contracts/zoom",
  "generator/appearance",
  "generator/design",
  "registry/logical",
  "renderers/web/appearance",
  "renderers/web/automatic",
  "renderers/web/behave",
  "renderers/web/bindings",
  "renderers/web/built-in/structure",
  "renderers/web/compiler",
  "renderers/web/compose",
  "renderers/web/panzoom",
  "resolver/palette",
  "resolver/resolve",
  "viewer/common/choice",
  "viewer/common/viewport",
];
const texts = (dir: string): string[] =>
  readdirSync(join(home, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => readFileSync(join(home, dir, f), "utf8"));
const referred = (dir: string): string[] =>
  texts(dir)
    .flatMap((text) => [
      ...text.matchAll(
        /(?:from|import)\s*\(?\s*"[^"]*\/design-system-builder\/([^"]+)"/g,
      ),
    ])
    .map(([, at = ""]) => at);
test("試験は、Builder の試験の補助と、決めたファイルだけを読む", () => {
  const found = [...referred("tests"), ...referred("scripts")].filter(
    (x) => !x.startsWith("tests/support/"),
  );
  assert.deepEqual([...new Set(found)].sort(), allowed);
});
test("試験の補助の load でも、決めたファイルだけを読む", () => {
  const found = texts("tests").flatMap((text) =>
    [...text.matchAll(/\bload\(\s*["'`]([^"'`@]+)["'`]/g)].map(
      ([, at = ""]) => at,
    ),
  );
  assert.deepEqual([...new Set(found)].sort(), loaded);
});
test("製品の実装は、Builder を読まない", () => {
  assert.deepEqual(referred("src"), []);
});
