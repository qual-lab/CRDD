/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：共通枠の部品の構成と、狭い幅での切り替えを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { load, context, type Free, folder } from "../../support/official.ts";

const { project } = await load("build/types");
const { definitions } = await load("@product/definitions");
// Application の Variant の契約：Base と Workbench の入力を型で分け、矛盾する組合せを拒む。製品固有の名前・閾値・行き先を持たない。
const file = join(folder("Application"), "definition.ts"),
  source = readFileSync(file, "utf8");

test("Application は製品固有の名前・幅の閾値・行き先・画像を持たない", () => {
  for (const word of [
    /CRDD/i,
    /ソース管理|リポジトリ|ワークスペース|作業領域|プロフィール|ユーザー管理/,
    /max-width|matchMedia|\d{3,}px/,
    /\.(png|svg|jpe?g)['"]/,
    /useState|useEffect/,
  ])
    assert(
      !word.test(source.replaceAll("@crdd/design", "")),
      `Application に持たせない記述：${word}`,
    );
  // Workbench は Base と同じ主領域と格子を使い、別の配置を作らない。
  const { composition } = definitions.find(
      (d: Free) => d.owner === "Application",
    ),
    main = composition.children.filter((x: Free) => x.part === "Main");
  assert.equal(composition.part, "Container");
  assert.equal(main.length, 1);
  assert.equal(main[0].when, undefined);
});

test("Base と Workbench の入力は型で分かれ、矛盾する組合せを拒む", () => {
  const dir = join(context.work, "application-contract");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "contract.tsx"),
    `import {Application} from '@ui/Standard/Application'
const items=[{id:'a',label:'A',icon:'files' as const,current:true}]
export const ok=[
 <Application titleBar={<header/>} functionBar={<nav/>}>本文</Application>,
 <Application variant="Base" narrow titleBar={<header/>}><p>任意の中身</p></Application>,
 <Application variant="Workbench" narrow={false} label="主領域" titleBarContent={{leading:<span/>,trailing:<span/>}} functionBarContent={{items,secondary:items,profile:{id:'me',label:'本人',content:<span/>},onSelect:()=>{}}}>本文</Application>,
]
export const rejected=[
 // @ts-expect-error Workbench は帯そのもの（titleBar）を受け取らない
 <Application variant="Workbench" titleBar={<header/>} titleBarContent={{}} functionBarContent={{items,onSelect:()=>{}}}>本文</Application>,
 // @ts-expect-error Workbench は機能の一覧（functionBarContent）を必須とする
 <Application variant="Workbench" titleBarContent={{}}>本文</Application>,
 // @ts-expect-error Base は中身から組み立てる入力（titleBarContent）を受け取らない
 <Application variant="Base" titleBar={<header/>} titleBarContent={{}}>本文</Application>,
 // @ts-expect-error Base は上の帯（titleBar）を必須とする
 <Application variant="Base">本文</Application>,
 // @ts-expect-error Variant の名前は Base と Workbench だけ
 <Application variant="Shell" titleBar={<header/>}>本文</Application>,
]
`,
  );
  // 製品の範囲の設定（参照の名前の表）を受け継ぎ、対象だけを差し替える。
  writeFileSync(join(dir, "assets.d.ts"), "declare module '*.css'\n");
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      extends: project(context).replaceAll("\\", "/"),
      include: ["contract.tsx", "assets.d.ts"],
    }),
  );
  try {
    execFileSync(
      process.execPath,
      [
        resolve(
          import.meta.dirname,
          "../../../node_modules/typescript/bin/tsc",
        ),
        "-p",
        join(dir, "tsconfig.json"),
      ],
      { encoding: "utf8", stdio: "pipe" },
    );
  } catch (e) {
    assert.fail(e.stdout + e.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
