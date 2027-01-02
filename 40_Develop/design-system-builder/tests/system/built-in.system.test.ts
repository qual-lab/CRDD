/**
 * @packageDocumentation
 * @responsibility 組み込みの描画要素5種を一つの部品がすべて使う架空の定義だけで、描画・操作・型が揃い、つながらない属性と合わない値が、所有者を示して止まることを確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 組み込みの描画要素の接続・操作・値の読み取り
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import {
  area,
  builder,
  clean,
  generate,
  run as runNode,
  walk,
} from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import { loom, looms, withLoom } from "../support/built-in.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
after(clean);
const at = `${loom}/definition.ts`;
/** 定義の一部を変える。変わらない指定は、試験の誤りとして止める。 */
const edited = (from: string, to: string) => {
  const files = withLoom(),
    old = must(files[at]);
  assert.ok(old.includes(from), from);
  return { ...files, [at]: old.replace(from, () => to) };
};
describe("組み込み5種だけの部品", { skip }, () => {
  const browser = shareBrowser("loom-profile");
  let t: Tab, placed: string;
  before(async () => {
    const root = area("loom-view");
    writeDefinitions(root, withLoom());
    const done = await Promise.allSettled([
      placedPage(root, "UI-000901", looms, "loom-page").then((x) => {
        placed = x;
      }),
    ]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
    t = await browser.tab();
    await t.open(placed);
    await t.until("document.querySelector('#gallery #wide')");
  });
  after(async () => {
    await browser.close();
  });
  const run = <T>(code: string) =>
      t.run<T>(
        `(()=>{const q=(s)=>document.querySelector('#gallery '+s);${code}})()`,
      ),
    until = (code: string) =>
      t.until(
        `(()=>{const q=(s)=>document.querySelector('#gallery '+s);return ${code}})()`,
      );
  /** 折れ線の高さ。始まりの点が、自身の属性から決まる。 */
  const line = (where: string) =>
    run<string>(
      `return q('${where} svg').querySelector('polyline,path,line').outerHTML.match(/(?:points|d)="([^"]+)"/)?.[1]`,
    );
  test("役割ごとの意味と名前が、要素の種類によらず出る", async () => {
    assert.deepEqual(
      await run(
        "const r=q('#wide section'),h=q('#wide h2');return [r.getAttribute('aria-labelledby')===h.id&&!!h.id,h.textContent,q('#wide img').alt,q('#wide input[type=text],#wide input:not([type])').getAttribute('aria-label'),q('#wide input[type=checkbox]').checked,q('#wide [role=progressbar]').getAttribute('aria-valuenow')]",
      ),
      [true, "幅広", "写真", "語", false, "0.5"],
    );
  });
  test("根を指す結び付きは、置いた側が根へ ID を付けても、描いた要素を指す", async () => {
    assert.deepEqual(
      await run(
        "const to=(s)=>{const r=q(s+' section');return [!!r.id,q(s+' [aria-label=つまみ]').getAttribute('aria-describedby')===r.id]};return [to('#wide'),to('#crate'),q('#crate [aria-labelledby]:not(section)').getAttribute('aria-labelledby')===q('#crate section').id]",
      ),
      [[true, true], [true, true], true],
    );
  });
  test("処理と計算は、書いた属性・置いた側の指定・Variant の実効値を、型の付いた数で読む", async () => {
    const start = async (where: string) => {
      const [, y] = must(await line(where))
        .replace(/[ML]/g, "")
        .trim()
        .split(/[ ,]+/)
        .map(Number);
      return y;
    };
    // 高さ 20 に、割合 0（省略と区別する）・0.75・指定した 0.5・受け渡した 0.25 を掛ける。
    assert.equal(await start("#wide"), 0);
    assert.equal(await start("#slim"), 15);
    assert.equal(await start("#given"), 10);
    assert.equal(await start("#crate"), 5);
  });
  test("0 の指定・Variant・割合の大きさが、描いた寸法に出る", async () => {
    assert.deepEqual(
      await run(
        "const pad=(s)=>getComputedStyle(q(s+' section')).paddingInlineStart,w=(s)=>q(s+' [role=progressbar]').firstElementChild.getBoundingClientRect().width;return [pad('#wide'),pad('#slim'),pad('#given'),w('#wide'),w('#slim'),w('#given')]",
      ),
      ["7px", "3px", "0px", 40, 0, 80],
    );
  });
  test("読み込めない画像は、定義の状態へ知らせる", async () => {
    await until("q('#slim').textContent.includes('見つからない')");
    assert.ok(
      !(await run<string>("return q('#wide').textContent")).includes(
        "見つからない",
      ),
    );
  });
  test("書いた値・印・公開の処理が、同じ状態へつながる", async () => {
    await run(
      "const i=q('#wide input');i.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'糸');i.dispatchEvent(new Event('input',{bubbles:true}));q('#wide input[type=checkbox]').click()",
    );
    await until(
      "q('#wide input').value==='糸'&&q('#wide input[type=checkbox]').checked",
    );
    // 文字の変換を終える Enter では、確定しない。
    await run(
      "for(const x of [{isComposing:true},{keyCode:229}])document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...x}))",
    );
    // 確定していれば、次の描画までに文が入る。
    await t.run("new Promise(r=>setTimeout(r,100))");
    assert.equal(await run("return q('#sent').textContent"), "");
    await t.key("Enter", 13);
    await until("q('#sent').textContent==='糸'");
    await run("q('#reset').click()");
    await until(
      "q('#wide input').value===''&&document.activeElement===q('#wide input')",
    );
  });
  test("同じ部位を2か所に置いても、それぞれの操作と、中の操作への焦点の移動が分かれる", async () => {
    const press = (name: string) =>
      run(
        `[...document.querySelectorAll('#gallery #wide button')].find(b=>b.textContent==='${name}').click()`,
      );
    await press("末尾");
    await until("document.activeElement.textContent==='丙'");
    await press("先頭");
    await until("document.activeElement.textContent==='甲'");
    await press("乙");
    await until("q('#sent').textContent==='乙'");
  });
  test("押したまま動かした量を、始まりからの差で知らせる", async () => {
    await run(
      "const g=q('#wide [role=group]'),b=g.getBoundingClientRect(),e=(n,x,y)=>g.dispatchEvent(new PointerEvent(n,{bubbles:true,cancelable:true,pointerId:1,button:0,buttons:n==='pointerup'?0:1,isPrimary:true,clientX:b.x+x,clientY:b.y+y}));e('pointerdown',2,2);e('pointermove',12,5);e('pointerup',12,5)",
    );
    await until("q('#wide').textContent.includes('動き End 10 3')");
  });
  test("描画の途中で、誤りも警告も出さない", () =>
    assert.deepEqual(t.errors, []));
});
describe("つながらない属性と値は、所有者と場所を示して止まる", {
  concurrency: 3,
}, () => {
  const cases: readonly (readonly [string, string, string, RegExp])[] = [
    [
      "描く配置のない属性",
      "attr('Heading','Fill'",
      "attr('Nowhere','Fill'",
      /属性を描く配置がない Loom \/ Nowhere\.Fill/,
    ],
    [
      "状態を示す入力のない状態",
      "attr('Row','Fill',{",
      "attr('Row','Fill',{Disabled:'@Default',",
      /状態を示す配置がない Loom \/ Row\.Fill Disabled/,
    ],
    [
      "名前のない属性の参照",
      "style('Graph.Height')",
      "style('Graph.Depth')",
      /Loom[\s\S]*Graph\.Depth/,
    ],
    [
      "同じ部位への二重の指定",
      "{part:'Heading',of:'@Text',",
      "{part:'Heading',of:'@Text',appearance:{Fill:'Current'},",
      /Loom[\s\S]*Heading/,
    ],
    [
      "登録のない組み込み",
      "part:'Gauge',of:'@Region'",
      "part:'Gauge',of:'@Panel'",
      /Loom[\s\S]*@Panel/,
    ],
    [
      "役割にない通知",
      "props:{role:'List',label:'並び'}",
      "props:{role:'List',label:'並び',onPress:event('reset')}",
      /Loom[\s\S]*Rows[\s\S]*onPress/,
    ],
    [
      "同じ構成にない配置の参照",
      "labelledBy:'Heading'",
      "labelledBy:'Title'",
      /Loom[\s\S]*Title/,
    ],
    [
      "ない公開の処理",
      "onPress:event('step','First')",
      "onPress:call('Meter.enlarge')",
      /Loom[\s\S]*enlarge/,
    ],
    [
      "役割にない処理",
      "children.Word.focus()",
      "children.Photo.focus()",
      /@Image が公開していない処理[\s\S]*children\.Photo\.focus/,
    ],
    [
      "ない部位の読み取り",
      "(styles.Graph.Height??0)*",
      "styles.Depth.Height*",
      /自身の属性がない Loom Depth\.Height/,
    ],
    [
      "数で読めない属性の読み取り",
      "(styles.Graph.Height??0)*",
      "styles.Container.WidthMode*",
      /計算で読む属性は、幅や入力方式で変わらない px の寸法・数・一色の塗りにする .*WidthMode/,
    ],
  ];
  for (const [name, from, to, expected] of cases)
    test(name, async () => {
      const root = area(`loom-${cases.findIndex((c) => c[0] === name)}`);
      writeDefinitions(root, edited(from, to));
      const r = await generate(root);
      assert.equal(r.code, 1, r.out);
      assert.match(r.error, expected);
    });
});
describe("計算と処理の型", { concurrency: 3 }, () => {
  const checked = async (name: string, files: Record<string, string>) => {
    const root = area(`loom-type-${name}`),
      work = join(root, "work");
    writeDefinitions(root, files);
    mkdirSync(work, { recursive: true });
    const made = await runNode([
      join(builder, "src/build/child.ts"),
      "compose",
      join(root, "04_UI/Definitions"),
      "UI-000901",
      work,
    ]);
    assert.equal(made.code, 0, made.error);
    return (
      await runNode([
        join(builder, "node_modules/typescript/bin/tsc"),
        "-p",
        must(walk(work).find((f) => f.endsWith("tsconfig.json"))),
      ])
    ).out;
  };
  test("正しい定義は、型検査を通る", async () =>
    assert.equal(await checked("right", withLoom()), ""));
  for (const [name, from, to, expected] of [
    ["通知の値の型", "setOn(to)}", "setOn(String(to))}", /not assignable/],
    [
      "値がないことのある寸法",
      "(styles.Graph.Height??0)*",
      "styles.Graph.Height*",
      /possibly 'undefined'/,
    ],
    ["計算の戻り値", "level*100}", "String(level)}", /not assignable/],
  ] as const)
    test(`${name}の違いは、型検査で分かる`, async () =>
      assert.match(await checked(name, edited(from, to)), expected));
});
