/**
 * @packageDocumentation
 * @responsibility この製品の UI-lib を実際に作り、すべての部品・画面・UI が、厳しい型の設定と閲覧画面のない環境で読み込め、代表の部品と画面を描けることを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope UI-000021 の UI-lib
 * @boundary 子プロセスとリポジトリ内の一時領域。通信・製品の実装との接続は使わない
 */
import assert from "node:assert/strict";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import {
  area,
  builder,
  clean,
  definitions,
  repository,
  run,
} from "../../../../design-system-builder/tests/support/area.ts";

after(clean);
const home = resolve(import.meta.dirname, "../../..");
let at = "",
  out = "";
/** 出力の中の、公開する描画の名前。 */
const made = (folder: string) =>
  readdirSync(join(out, folder))
    .filter((f) => f.endsWith(".js"))
    .map((f) => f.slice(0, -3));
before(async () => {
  at = area("workbench-library");
  out = join(at, "src/ui");
  mkdirSync(join(at, "src"));
  const r = await run([
    join(builder, "bin/design-system-builder.ts"),
    "library",
    "--root",
    repository,
    "--ui",
    "UI-000021",
    "--out",
    out,
  ]);
  assert.equal(r.code, 0, r.error);
  // 製品の実装と同じ依存で読む。
  symlinkSync(join(home, "node_modules"), join(at, "node_modules"), "junction");
  writeFileSync(join(at, "package.json"), '{"type":"module"}');
});
test("すべての画面と UI を公開する", () => {
  assert.deepEqual(
    made("screens"),
    readdirSync(definitions).filter((x) => x.startsWith("SCR-")),
  );
  assert.deepEqual(made("applications"), ["UI-000021"]);
});
test("すべての公開する描画が、製品の型の設定で読み込める", async () => {
  const file = join(at, "src/all.ts");
  writeFileSync(
    file,
    [
      ...["components", "applications", "screens"].flatMap((f) =>
        made(f).map((n) => `import "./ui/${f}/${n}.js";`),
      ),
      'import {Button} from "./ui/components/Button.js";',
      'import {createElement} from "react";',
      'export const ok = createElement(Button, {variant: "primary", children: "送る"});',
      "// @ts-expect-error 選択肢にない Variant",
      'export const wrong = createElement(Button, {variant: "Nothing", children: "送る"});',
      "",
    ].join("\n"),
  );
  const r = await run([
    join(builder, "node_modules/typescript/bin/tsc"),
    "--ignoreConfig",
    "--noEmit",
    "--strict",
    "--exactOptionalPropertyTypes",
    "--noUncheckedIndexedAccess",
    "--verbatimModuleSyntax",
    "--module",
    "NodeNext",
    "--target",
    "ES2023",
    "--lib",
    "ES2023,DOM,DOM.Iterable",
    "--types",
    "react",
    file,
  ]);
  assert.equal(r.code, 0, r.out);
});
test("閲覧画面のない環境で、すべてを読み込み、部品と画面を描ける", async () => {
  const file = join(at, "src/draw.mjs"),
    sample = JSON.parse(
      readFileSync(join(definitions, "SCR-000044/Samples/sample.json"), "utf8"),
    ) as { properties: { model: { instructor: string } } };
  writeFileSync(
    file,
    `import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {DesignRoot} from "./ui/environment.js";
const all=${JSON.stringify(["components", "applications", "screens"].flatMap((f) => made(f).map((n) => `./ui/${f}/${n}.js`)))};
for (const x of all) { const m=await import(x); if(!Object.values(m).some(v=>typeof v==="function"))throw Error("描画がない "+x); }
const {Button}=await import("./ui/components/Button.js");
const draw=x=>renderToStaticMarkup(createElement(DesignRoot,{brand:"crdd",theme:"default",children:x}));
const Screen=Object.values(await import("./ui/screens/SCR-000044.js")).find(v=>typeof v==="function");
process.stdout.write(JSON.stringify([draw(createElement(Button,{variant:"primary",children:"送る"})),draw(createElement(Screen,${JSON.stringify(sample.properties)}))]));
`,
  );
  const r = await run([file]);
  assert.equal(r.code, 0, r.error);
  const [button = "", screen = ""] = JSON.parse(r.out) as string[];
  assert.match(button, /<button[^>]*>.*送る/s);
  // 渡した値が、画面の本文に出る。
  assert.ok(screen.includes(sample.properties.model.instructor), screen);
});
