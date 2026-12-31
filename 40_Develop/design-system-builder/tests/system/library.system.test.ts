/**
 * @packageDocumentation
 * @responsibility 製品の実装へ組み込む描画（UI-lib）を、公開入口から、架空の製品の指定した場所へ作り、型・描画・再現性・上書きの保護・混ぜないものを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope UI-lib の生成
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { area, builder, clean, digest, run, walk } from "../support/area.ts";
import { child, minimal, writeDefinitions } from "../support/minimal.ts";

after(clean);
const ui = "UI-000902",
  bazaar = {
    id: ui,
    namespace: "Bazaar",
    udc: "UDC-000901",
    key: "Placard",
    scr: "SCR-000901",
  };
let root = "",
  out = "";
/** 出力先は、製品のどの場所でもよい。 */
const library = (to: string, id = ui) =>
  run([
    join(builder, "bin/design-system-builder.ts"),
    "library",
    "--root",
    root,
    "--ui",
    id,
    "--out",
    to,
  ]);
before(async () => {
  root = area("library");
  out = join(root, "shop/src/drawn");
  writeDefinitions(root, { ...minimal(), ...child(bazaar) });
  const r = await library(out);
  assert.equal(r.code, 0, r.error);
});
test("部品・画面・テーマと環境の入口を作り、閲覧画面・見本・Node.js の処理・作業場所を含めない", () => {
  const files = Object.keys(digest(out));
  for (const f of [
    "components/Placard.js",
    "components/Placard.d.ts",
    "components/Tile.js",
    "screens/SCR-000901.js",
    "screens/SCR-000901.d.ts",
    "environment.js",
    "environment.d.ts",
    "tokens/themes.css",
    "tokens/assets/Acme/Logos/nova.svg",
    "generated.json",
  ])
    assert.ok(files.includes(f), `${f} がない\n${files.join("\n")}`);
  for (const f of walk(out).filter((f) => /\.(?:js|ts|css)$/.test(f))) {
    const text = readFileSync(f, "utf8");
    assert.doesNotMatch(
      text,
      /from "node:|visualIndex|\bviewer\/|crdd-tmp|架空の印/,
      f,
    );
    // 外の参照は React だけ。
    for (const [, name = ""] of text.matchAll(
      /(?:from|import)\s*"([^".][^"]*)"/g,
    ))
      assert.match(name, /^react(-dom)?(\/|$)/, `${f} ${name}`);
  }
});
test("製品の厳しい型の設定で使え、閲覧画面なしで描ける。誤った入力は型で止まる", async () => {
  const shop = join(root, "shop");
  symlinkSync(
    join(builder, "node_modules"),
    join(shop, "node_modules"),
    "junction",
  );
  writeFileSync(join(shop, "package.json"), '{"type":"module"}');
  const use = (name: string, props: string) =>
    writeFileSync(
      join(shop, "src", name),
      `import {createElement} from "react";
import {DesignRoot} from "./drawn/environment.js";
import {Placard} from "./drawn/components/Placard.js";
export const page = createElement(DesignRoot, {brand: "nova", theme: "dusk", children: createElement(Placard, ${props})});
`,
    );
  use("use.ts", '{label: "札の名前", items: ["一", "二"]}');
  use("wrong.ts", "{label: 1}");
  const check = (file: string) =>
    run([
      join(builder, "node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--exactOptionalPropertyTypes",
      "--module",
      "NodeNext",
      "--target",
      "ES2023",
      "--lib",
      "ES2023,DOM,DOM.Iterable",
      "--types",
      "react",
      join(shop, "src", file),
    ]);
  const [good, wrong] = await Promise.all([check("use.ts"), check("wrong.ts")]);
  assert.equal(good.code, 0, good.out);
  assert.notEqual(wrong.code, 0);
  assert.match(wrong.out, /'number' is not assignable to type 'string'/);
  const drawn = await run([
    "--input-type=module",
    "-e",
    `const {renderToStaticMarkup}=await import(${JSON.stringify(`file:///${join(shop, "node_modules/react-dom/server.node.js").replaceAll("\\", "/")}`)});
const {page}=await import(${JSON.stringify(`file:///${join(shop, "src/use.ts").replaceAll("\\", "/")}`)});
process.stdout.write(renderToStaticMarkup(page))`,
  ]);
  assert.equal(drawn.code, 0, drawn.error);
  for (const x of ["札の名前", "一", "二"]) assert.ok(drawn.out.includes(x), x);
});
test("同じ定義からは、いつ・どこへ作っても同じ中身になり、前回の生成物は入れ替える", async () => {
  const elsewhere = join(root, "other/place"),
    kept = digest(out),
    [again, moved] = await Promise.all([library(out), library(elsewhere)]);
  assert.equal(again.code, 0, again.error);
  assert.equal(moved.code, 0, moved.error);
  assert.deepEqual(digest(out), kept);
  assert.deepEqual(digest(elsewhere), kept);
});
test("製品の側が書いたファイル・手で変えた生成物・別の UI の生成物は、消さずに止まる", async () => {
  const at = (name: string) => {
      const to = join(root, name);
      cpSync(out, to, { recursive: true });
      return to;
    },
    written = at("written"),
    changed = at("changed"),
    foreign = join(root, "foreign");
  mkdirSync(join(written, "components"), { recursive: true });
  writeFileSync(join(written, "components/Own.js"), "own");
  writeFileSync(join(changed, "components/Tile.js"), "changed");
  mkdirSync(foreign);
  writeFileSync(join(foreign, "app.js"), "app");
  for (const [to, id, why] of [
    [written, ui, /components\/Own\.js/],
    [changed, ui, /components\/Tile\.js/],
    [foreign, ui, /app\.js/],
    [out, "UI-000901", /ほかの UI の生成物/],
  ] as const) {
    const kept = digest(to),
      r = await library(to, id);
    assert.notEqual(r.code, 0, to);
    assert.match(r.error, why);
    assert.deepEqual(digest(to), kept);
  }
  assert.ok(existsSync(join(written, "components/Own.js")));
});
test("生成したものの一覧が読めないときと、中にリンクがあるときは、場所と対処を示して何も変えない", async () => {
  const at = (name: string) => {
      const to = join(root, name);
      cpSync(out, to, { recursive: true });
      return to;
    },
    broken = at("broken"),
    lacking = at("lacking"),
    linked = at("linked"),
    away = join(root, "away");
  writeFileSync(join(broken, "generated.json"), "{");
  writeFileSync(join(lacking, "generated.json"), "{}");
  mkdirSync(away);
  writeFileSync(join(away, "keep.txt"), "keep");
  symlinkSync(away, join(linked, "away"), "junction");
  for (const [to, why] of [
    [broken, /一覧を読めない .*generated\.json：/],
    [lacking, /一覧を読めない .*generated\.json：/],
    [linked, /リンクがある .*away：/],
  ] as const) {
    const r = await library(to);
    assert.notEqual(r.code, 0, to);
    assert.match(r.error, why);
    assert.ok(existsSync(join(to, "components/Tile.js")));
  }
  assert.equal(readFileSync(join(away, "keep.txt"), "utf8"), "keep");
});
test("定義に型の誤りがあれば、どのファイルの何行目かを示し、前の生成物を残す", async () => {
  const file = join(root, "04_UI/Definitions/UDC-000901/definition.ts"),
    text = readFileSync(file, "utf8"),
    kept = digest(out);
  writeFileSync(file, `${text}\nexport const wrong: number = "文字";\n`);
  try {
    const r = await library(out);
    assert.notEqual(r.code, 0);
    assert.match(r.error, /UDC-000901.definition\.ts\(\d+,\d+\): error TS2322/);
  } finally {
    writeFileSync(file, text);
  }
  assert.deepEqual(digest(out), kept);
});
