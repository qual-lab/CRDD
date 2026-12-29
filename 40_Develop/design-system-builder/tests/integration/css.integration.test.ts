/**
 * @packageDocumentation
 * @responsibility 属性を定義へ一つ足せば、CSS の名前を書き直さずに描け、CSS にない名前は型の検査で止まることを、Builder の写しで確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 属性から CSS の性質への自動の変換と、接続に書く性質の名前
 * @boundary 子プロセスとリポジトリ内の一時領域。Builder の写しだけを変え、実物は変えない
 */
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import { area, builder, clean, run, walk } from "../support/area.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
after(clean);
const spacing = `MarginInlineStart: { type: "dimension", input: "Spacing" },
  WordSpacing: { type: "dimension", input: "TokenOrZero" },
  FlexGrow: { ...amount, min: 0 },`,
  broken = `WordBreak: { ...keyword, choices: ["Normal", "Keep"] },`;
/** Builder を写し、属性の表と、列挙値の CSS の値だけを変える。 */
function copy(name: string, properties: string, words = ""): string {
  const root = area(name);
  for (const at of ["src", "tests/support"])
    cpSync(join(builder, at), join(root, at), { recursive: true });
  for (const [at, from, to] of [
    [
      "src/contracts/style-properties.ts",
      "export const properties = {\n",
      properties,
    ],
    ["src/renderers/web/bindings.ts", '  Wrap: { true: "wrap"', words],
  ] as const) {
    const file = join(root, at),
      body = readFileSync(file, "utf8");
    assert.equal(body.split(from).length, 2, at);
    writeFileSync(
      file,
      body.replace(from, at.includes("contracts") ? from + to : to + from),
    );
  }
  return root;
}
const added = copy(
    "added",
    `${spacing}\n  ${broken}\n`,
    '  WordBreak: { Normal: "normal", Keep: "keep-all" },\n',
  ),
  unknown = copy(
    "unknown",
    '  Nonesuch: { type: "dimension", input: "TokenOrZero" },\n',
  );
const compiled = (root: string, files: readonly string[]) => {
  const types = join(builder, "node_modules/@types").replaceAll("\\", "/"),
    config = join(root, "tsconfig.json");
  writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: {
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        module: "ESNext",
        moduleResolution: "bundler",
        target: "ES2023",
        allowImportingTsExtensions: true,
        typeRoots: [types],
        types: ["node"],
        paths: { react: [`${types}/react/index.d.ts`] },
      },
      files,
    }),
  );
  return run([
    join(builder, "node_modules/typescript/bin/tsc"),
    "-p",
    config,
    "--pretty",
    "false",
  ]);
};
/** その場所の型の誤り。写しは製品の範囲を持たないため、ほかの場所の参照の不足は数えない。 */
const errors = (out: string, file: string) =>
  [
    ...out.matchAll(
      new RegExp(
        `${file.replaceAll(".", "\\.")}\\((\\d+),\\d+\\): error (TS\\d+)`,
        "g",
      ),
    ),
  ].map(([, line, code]) => [Number(line), code]);
test("属性の表へ足した属性は、CSS の名前を登録せずに型の検査を通る", async () => {
  const { out } = await compiled(added, ["src/renderers/web/connect.ts"]);
  for (const file of ["bindings.ts", "connect.ts", "style-properties.ts"])
    assert.deepEqual(errors(out, file), [], out);
});
test("CSS にない名前になる属性は、変換の型の検査で止まる", async () => {
  const { code, out } = await compiled(unknown, [
    "src/renderers/web/bindings.ts",
  ]);
  assert.notEqual(code, 0);
  assert.equal(errors(out, "bindings.ts").length, 1, out);
  assert.match(out, /Type '"nonesuch"' is not assignable to type 'CssTarget/);
});
test("接続に書いた CSS の名前の誤りは、型の検査で止まる", async () => {
  const at = "src/names.ts",
    lines = [
      "import type { Connection } from './renderers/web/connect.ts';",
      "export const a: Connection['css'] = { 'Container.Width': 'widht' };",
      "export const b: Connection['css'] = { 'Container.Width': 'Width' };",
      "export const c: Connection['css'] = { 'Container.Width': 'width', 'Container.Gap': '--frame-gap' };",
    ];
  writeFileSync(join(added, at), lines.join("\n"));
  const { out } = await compiled(added, [at]);
  assert.deepEqual(
    errors(out, "names.ts"),
    [2, 3].map((line) => [line, "TS2820"]),
    out,
  );
});
test("足した属性は、定義の展開・公開型・接続・描画の規則まで届く", async () => {
  const root = area("through"),
    work = join(root, "work"),
    at = "CMP-000903/definition.ts",
    files = minimal(),
    own = {
      MarginInlineStart: ["Value.4px", "4px", "margin-inline-start", "Spacing"],
      WordSpacing: ["Value.2px", "2px", "word-spacing", "0\\||TokenOrZero"],
      FlexGrow: ["Value.2", "2", "flex-grow", "number"],
      WordBreak: ["Value.Keep", "keep-all", "word-break", "'Normal'\\|'Keep'"],
    },
    last = "attr('Container','PaddingInline','Value.9px')",
    body = must(files[at]);
  assert.ok(body.includes(last));
  files[at] = body.replace(
    last,
    [
      last,
      ...Object.entries(own).map(
        ([name, [value]]) => `attr('Container','${name}','${value}')`,
      ),
    ].join(","),
  );
  writeDefinitions(root, files);
  // 写しは道具（Vite など）を持たないため、実物の Builder のものを使う。
  const hook = `import {registerHooks} from "node:module";registerHooks({resolve:(s,c,next)=>next(s,/^[\\w@]/.test(s)&&!/^(@product|@ui|@crdd|node:|file:|data:)/.test(s)?{...c,parentURL:${JSON.stringify(pathToFileURL(join(builder, "package.json")).href)}}:c)})`;
  const r = await run([
    "--import",
    `data:text/javascript,${encodeURIComponent(hook)}`,
    join(added, "tests/support/evaluate.ts"),
    join(root, "04_UI/Definitions"),
    "UI-000901",
    work,
  ]);
  assert.equal(r.code, 0, r.error);
  const { css } = JSON.parse(
      readFileSync(join(work, "result.json"), "utf8"),
    ) as { css: string },
    types = walk(work)
      .filter((f) => f.endsWith("appearance.ts"))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
  for (const [name, [, value, property, type]] of Object.entries(own)) {
    assert.ok(
      css.includes(`{${property}:var(--bind-Tile-Container-${name})}`),
      name,
    );
    assert.ok(
      css.includes(
        `--Semantic-Components-Tile-Primary-Container-${name}:${value}`,
      ),
      `${name} ${value}`,
    );
    assert.match(types, new RegExp(`${name}\\??:[^;\\n]*${type}`), name);
  }
});
