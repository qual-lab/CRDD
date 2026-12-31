/**
 * @packageDocumentation
 * @responsibility 画面の束が、共有する描画・表示環境・製品のデータを、参照の書き方によらず描画の束から使い、二重に取り込めば生成を止めることを、架空の製品で確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 描画の束と、使う側の束の分担
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { area, clean, run } from "../support/area.ts";
import { child, minimal, writeDefinitions } from "../support/minimal.ts";
after(clean);
/** 画面を一つ持つ、架空の製品。 */
const bazaar = {
  id: "UI-000902",
  namespace: "Bazaar",
  udc: "UDC-000901",
  key: "Placard",
  scr: "SCR-000901",
};
const entries = {
  // 同じ入口の、四つの書き方。
  ways: `import {brands as a} from '<src>/viewer/system/system.ts'
import {brands as b} from './<src>/viewer/screens/../system/system.ts'
import {brands as c} from '@crdd/design/web'
import {brands as d} from '<src>/renderers/web/index.ts'
import {Region} from '@crdd/design/built-in'
import {Region as Same} from '<src>/renderers/web/built-in/index.ts'
export const seen=[a,b,c,d,Region,Same]`,
  data: `import {input} from '@product/runtime'
export const seen=input.css`,
  environment: `import {EnvironmentContext} from '<src>/renderers/web/environment.tsx'
export const seen=EnvironmentContext`,
  unknown: `import {Regoin} from '@crdd/design/built-in'
export const seen=Regoin`,
  whole: `import Region from '@crdd/design/built-in'
export const seen=Region`,
  dom: `import D from 'react-dom'
export const seen=D`,
  star: `export * from '@crdd/design/web'`,
  view: `import * as View from '@ui/Bazaar/screens/SCR-000901'
export const seen=View`,
  copy: `import * as View from '<work>/SCR-000901.tsx'
export const seen=View`,
  launch: `import {open} from '<src>/viewer/screens/launch.tsx'
export const seen=open`,
  lost: `import {Lost} from '@ui/Bazaar/screens/SCR-000901'
export const seen=Lost`,
};
let made: Record<keyof typeof entries, { js?: string; error?: string }>;
before(async () => {
  const at = area("bundle-shared");
  writeDefinitions(at, { ...minimal(), ...child(bazaar) });
  writeFileSync(join(at, "entries.json"), JSON.stringify(entries));
  const r = await run([
    join(import.meta.dirname, "../support/bundle-child.ts"),
    join(at, "04_UI/Definitions"),
    "UI-000902",
    at,
  ]);
  assert.equal(r.code, 0, r.error);
  made = JSON.parse(readFileSync(join(at, "made.json"), "utf8"));
});
test("共有の入口は、相対の書き方が違っても一つの実体を使い、束へ取り込まない", () => {
  const { js = "", error } = made.ways;
  assert.equal(error, undefined);
  assert.ok(js.length < 2000, `${js.length} 文字`);
  assert.match(js, /Design\.builtIn/);
  assert.doesNotMatch(js, /Ground\.Sheet|createContext/);
});
test("製品のデータや表示環境を画面の束へ取り込む参照は、ファイルを示して止まる", () => {
  assert.match(
    made.data.error ?? "",
    /描画の束と二重に取り込む data：.*runtime\.ts/,
  );
  assert.match(
    made.environment.error ?? "",
    /描画の束と二重に取り込む environment：.*environment\.tsx/,
  );
});
test("組み込みの描画要素にない名前は、取り込む側を示して止まる", () => {
  assert.match(
    made.unknown.error ?? "",
    /公開していない名前 Regoin（@crdd\/design\/built-in）.*unknown\.tsx/,
  );
});
test("束の中で未定義の値になる参照は、書き方によらず止まる", () => {
  assert.match(
    made.whole.error ?? "",
    /名前を示さずに参照する @crdd\/design\/built-in.*whole\.tsx/,
  );
  assert.match(
    made.dom.error ?? "",
    /名前を示さずに参照する react-dom.*dom\.tsx/,
  );
  assert.match(
    made.star.error ?? "",
    /まとめて公開し直せない @crdd\/design\/web.*star\.tsx/,
  );
});
test("UI・画面の描画は、アプリケーションの束から使い、画面の束へ取り込まない", () => {
  const { js = "", error } = made.view;
  assert.equal(error, undefined);
  assert.ok(js.length < 2000, `${js.length} 文字`);
  assert.match(js, /Assembly\.View\d/);
  assert.match(made.lost.error ?? "", /公開していない名前 Lost/);
});
test("UI の描画や起動の処理を画面の束がもう一度取り込むと、ファイルを示して止まる", () => {
  assert.match(
    made.copy.error ?? "",
    /アプリケーションの束と二重に取り込む copy：.*SCR-000901\.tsx/,
  );
  assert.match(
    made.launch.error ?? "",
    /アプリケーションの束と二重に取り込む launch：.*launch\.tsx/,
  );
});
