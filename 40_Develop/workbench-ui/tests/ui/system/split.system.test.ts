/**
 * @packageDocumentation
 * @responsibility 左右に分ける画面の表示の切替が、どの画面でも同じ場所と順で働き、比率・焦点・選択・入力を保つことと、ソース管理の一覧の折り畳みと行の段数が、一覧の実際の幅に従うことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの画面の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  clean,
  repository,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
  type Tab,
} from "../../../../design-system-builder/tests/support/browser.ts";

/** 左右に分ける画面。利用関係の試験が、過不足のないことを確かめる。 */
const screens = [
  ...["21", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33"],
  ...["42", "49", "50", "52"],
].map((n) => `SCR-0000${n}`);
/** 別タブで開く前に選ぶ、既定と違う対象と表示。 */
const moves: Record<string, readonly string[]> = {
  "SCR-000025": ["(v.line('OBJ-000021'),v.tab('日程'))"],
  "SCR-000026": ["v.row('TOPIC-000036')"],
  "SCR-000027": ["v.row('#47')"],
  "SCR-000028": ["v.row('MTG-000013')"],
  "SCR-000030": ["v.row('beacon')"],
  "SCR-000031": ["v.row('メイン')"],
  "SCR-000032": ["v.row('ren@example.com')", "v.tab('記録')"],
  "SCR-000033": ["v.row('coding')", "v.tab('ツール')"],
};
/** 画面の役割と名前だけで探す操作。 */
const helper = `window.v=(()=>{
const seen=(q)=>[...document.querySelectorAll('.system '+q)].filter(e=>e.checkVisibility()),
 choices=()=>seen('input[type=radio]').filter(e=>/のみ表示$|^左右に並べる$/.test(e.getAttribute('aria-label')??'')),
 bars=(way)=>seen('[role=separator]').filter(e=>e.getAttribute('aria-orientation')===way),
 value=(way)=>bars(way).map(e=>Math.round(+e.getAttribute('aria-valuenow'))),
 heads=()=>seen('button[aria-expanded]').filter(e=>/^(コミット履歴|変更ファイル)/.test(e.textContent.trim())),
 rows=()=>[...new Set(seen('.list-item-choice').map(e=>Math.round(e.getBoundingClientRect().height)))];
return {
 choose:(i)=>{const e=choices()[i];e.focus();e.click()},
 key:(way,key)=>{const e=bars(way)[0];e.focus();e.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}))},
 tab:(n)=>seen('[role=tab]').find(e=>e.textContent.includes(n)).click(),
 fold:(i)=>heads()[i].click(),
 press:(n)=>{const e=seen('button').findLast(e=>(e.getAttribute('aria-label')??e.textContent).trim()===n);e.focus();e.click()},
 row:(n)=>seen('.list-item-choice').find(e=>e.textContent.includes(n)).click(),
 line:(n)=>seen('[role=row]').find(e=>e.textContent.includes(n)).click(),
 cell:()=>seen('td button[aria-pressed]')[0].click(),
 tools:()=>{const g=choices()[0]?.closest('[role=radiogroup]')?.getBoundingClientRect(),y=(r)=>r.top<(g?.bottom??0)&&r.bottom>(g?.top??0);return seen('button').filter(e=>y(e.getBoundingClientRect())&&['更新','別タブで開く'].includes(e.getAttribute('aria-label'))).map(e=>[e.getAttribute('aria-label'),e.getBoundingClientRect().right<=g.left])},
 apart:()=>seen('button').filter(e=>e.getAttribute('aria-label')==='別タブで開く').length,
 picked:()=>seen('[aria-pressed=true],[aria-current=true],[aria-selected=true]').map(e=>e.textContent.trim()),
 told:()=>seen('[role=status]').map(e=>e.textContent.trim()).filter(Boolean),
 find:(x)=>{const e=seen('input:not([type=radio]):not([type=checkbox])')[0];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,x);e.dispatchEvent(new Event('input',{bubbles:true}))},
 found:()=>seen('input:not([type=radio]):not([type=checkbox])')[0]?.value,
 look:()=>{const c=choices(),g=c[0]?.closest('[role=radiogroup]')?.getBoundingClientRect();return {
  count:c.length,on:c.findIndex(e=>e.checked),place:g?[g.x,g.y,g.width,g.height].map(Math.round):null,end:g?Math.round(innerWidth-g.right):null,
  sides:value('vertical'),lists:value('horizontal'),open:heads().map(e=>e.getAttribute('aria-expanded')==='true'),rows:rows(),
  focus:c.includes(document.activeElement),over:document.documentElement.scrollWidth-innerWidth}}
}})();1`;
type Look = {
  count: number;
  on: number;
  place: number[] | null;
  end: number | null;
  sides: number[];
  lists: number[];
  open: boolean[];
  rows: number[];
  focus: boolean;
  over: number;
};

describe("左右の表示の切替", {
  concurrency: 2,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("split-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = async (t: Tab, id: string, theme = "snow", more = "") => {
    await t.open(
      join(repository, `04_UI/Design_System/Screens/${id}/index.html`),
      `?mode=preview&brand=crdd&theme=${theme}&scope=ui${more}`,
    );
    await t.until("document.querySelector('.system button')");
    await t.run(helper);
  };
  /** 操作し、描き終えた後の様子を読む。 */
  const look = async (t: Tab, act = "1") => {
    await t.run(`(${act},1)`);
    await t.run(
      "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),120)))",
    );
    return t.run<Look>("v.look()");
  };

  test("別タブで開く操作は、更新と表示の切替の間に置き、選んだ対象を添えて同じ画面を開く", async () => {
    const t = await browser.tab(881, 900),
      narrow = await browser.tab(880, 900);
    after(() => Promise.all([t.close(), narrow.close()]));
    for (const id of screens.slice(0, 11)) {
      await opened(t, id);
      const first = await look(t);
      assert.equal(first.over, 0, id);
      assert.deepEqual(
        await t.run("v.tools()"),
        [
          ["更新", true],
          ["別タブで開く", true],
        ],
        id,
      );
      // 既定と違う対象・表示を選び、開いた側が同じ所から始まることを見る。
      for (const act of moves[id] ?? ["1"]) {
        await opened(t, id);
        const initial = await t.run<string[]>("v.picked()");
        await look(t, act);
        const before = await t.run<string[]>("v.picked()");
        if (act !== "1") assert.notDeepEqual(before, initial, `${id} ${act}`);
        await t.run(
          "window.open=(u)=>{window.opened=String(u);return null},v.press('別タブで開く'),1",
        );
        await look(t);
        const at = await t.run<string | null>("window.opened??null");
        assert.ok(at, `${id} ${act}`);
        const url = new URL(at);
        assert.match(url.pathname, new RegExp(`/${id}/index.html$`));
        await t.open(
          join(repository, `04_UI/Design_System/Screens/${id}/index.html`),
          url.search,
        );
        await t.until("document.querySelector('.system button')");
        await t.run(helper);
        await look(t);
        assert.deepEqual(await t.run("v.picked()"), before, `${id} ${act}`);
      }
      await opened(narrow, id);
      assert.equal(await narrow.run("v.apart()"), 0, id);
    }
  });
  for (const width of [1440, 881])
    test(`幅${width}pxで、どの画面も三つの見せ方を末尾の同じ場所で切り替え、直前の比率と焦点を保つ`, async () => {
      const t = await browser.tab(width, 900),
        ends = new Set<number | null>();
      after(() => t.close());
      for (const id of screens) {
        await opened(t, id);
        const first = await look(t);
        assert.deepEqual([first.count, first.on], [3, 1], id);
        assert.equal(first.sides.length, 1, id);
        assert.deepEqual(first.place?.slice(2), [106, 36], id);
        ends.add(first.end);
        const moved = await look(t, "v.key('vertical','ArrowLeft')");
        assert.notDeepEqual(moved.sides, first.sides, id);
        // 分割 → 左だけ → 右だけ → 分割。左右だけの間は、境界を出さない。
        for (const i of [0, 2, 1]) {
          const now = await look(t, `v.choose(${i})`);
          assert.deepEqual(
            [now.on, now.place, now.focus, now.over],
            [i, first.place, true, 0],
            `${id} ${i}`,
          );
          assert.deepEqual(now.sides, i === 1 ? moved.sides : [], id);
        }
      }
      assert.equal(ends.size, 1, [...ends].join());
      assert.deepEqual([t.errors, t.requests], [[], []]);
    });

  test("どの見せ方でも、更新の結果を見えている所に一つだけ示し、見せ方を変えない", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    for (const id of screens) {
      for (const i of [0, 1, 2]) {
        await opened(t, id);
        await look(t, `v.choose(${i})`);
        const now = await look(t, "v.press('更新')");
        const told = (await t.run<string[]>("v.told()")).filter((x) =>
          x.includes("更新しました"),
        );
        assert.deepEqual(
          [told.length, now.on, now.over],
          [1, i, 0],
          `${id} ${i}`,
        );
      }
    }
    assert.deepEqual(t.errors, []);
  });

  test("左だけの見せ方で下書きを破棄すると、並べた表示へ戻し、見えている詳細の見出しへ焦点を移す", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    await opened(t, "SCR-000033");
    await look(t, "v.row('docs')");
    await look(t, "v.press('分類を削除')");
    await look(t, "v.press('分類を削除')");
    await look(t, "v.choose(0)");
    await look(t, "v.press('変更を破棄')");
    const now = await look(t, "v.press('破棄')");
    assert.equal(now.on, 1);
    assert.deepEqual(
      await t.run(
        "[document.activeElement.textContent,document.activeElement.checkVisibility(),v.told().some(x=>x.includes('破棄しました'))]",
      ),
      ["役割ごとの選択", true, true],
    );
    assert.deepEqual(t.errors, []);
  });

  test("狭い幅では、切替を出さず、一つの領域だけを見せる", async () => {
    const t = await browser.tab(880, 900);
    after(() => t.close());
    for (const id of screens) {
      await opened(t, id);
      const now = await look(t);
      assert.deepEqual([now.count, now.sides, now.over], [0, [], 0], id);
    }
    assert.deepEqual(t.errors, []);
  });

  test("ソース管理の履歴は、上下の一覧を片方ずつ畳め、どちらも閉じた状態にならず、左右の切替をまたいで比率と入力を保つ", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    await opened(t, "SCR-000021", "onyx");
    const first = await look(t, "v.tab('コミット履歴')");
    assert.deepEqual([first.open, first.lists.length], [[true, true], 1]);
    await look(t, "v.find('描画')");
    const moved = await look(t, "v.key('horizontal','ArrowDown')");
    assert.notDeepEqual(moved.lists, first.lists);
    const top = await look(t, "v.fold(0)");
    assert.deepEqual([top.open, top.lists], [[false, true], []]);
    // 残った一方を閉じると、他方が開く。
    const swapped = await look(t, "v.fold(1)");
    assert.deepEqual(swapped.open, [true, false]);
    await look(t, "v.choose(2)");
    const kept = await look(t, "v.choose(1)");
    assert.deepEqual(kept.open, [true, false]);
    const both = await look(t, "v.fold(1)");
    assert.deepEqual([both.open, both.lists], [[true, true], moved.lists]);
    assert.equal(await t.run("v.found()"), "描画");
    // 変更の一覧の比率は、履歴の比率と別に覚える。
    const tree = await look(t, "v.tab('作業ツリー')");
    assert.deepEqual(tree.lists, first.lists);
    assert.deepEqual(
      (await look(t, "v.tab('コミット履歴')")).lists,
      moved.lists,
    );
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });

  test("狭い幅では、ソース管理の更新の結果を横書きのまま読め、比較の根拠から表へ戻っても広い幅の見せ方を変えない", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    await opened(t, "SCR-000042");
    await look(t, "v.cell()");
    await look(t, "v.choose(2)");
    await t.size(800, 900);
    await look(t, "v.press('比較の表へ戻る')");
    await t.size(1440, 900);
    assert.equal((await look(t)).on, 2);
    await t.size(393, 900);
    await opened(t, "SCR-000021");
    await look(t, "v.press('更新')");
    const [width, height] = await t.run<number[]>(
      "(()=>{const r=[...document.querySelectorAll('.system [role=status]')].find(e=>e.checkVisibility()&&e.textContent.includes('更新しました')).getBoundingClientRect();return [r.width,r.height]})()",
    );
    assert.ok((width ?? 0) > 200 && (height ?? 99) < 60, `${width}×${height}`);
    assert.deepEqual(t.errors, []);
  });

  test("一段の行に入りきらないパスは、途中を省いて直近のフォルダーとファイル名を残し、行の高さと増減の行数を崩さない", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    await opened(t, "SCR-000021");
    // 見本の文字だけを長くし、描いた文字の端が見えている範囲にあるかを測る。
    const seen = await t.run<Record<string, boolean | number>>(`(()=>{
     const row=[...document.querySelectorAll('.system .list-item-choice')].find(e=>/src\\/diff\\//.test(e.textContent)&&e.checkVisibility());
     const text=(x)=>{const w=document.createTreeWalker(row,4);let n;while(n=w.nextNode())if(n.data===x&&n.parentElement.checkVisibility())return n;throw Error(x)};
     const rest=text('diff/'),file=text('render.ts');
     rest.data='design-system-builder/very/long/nested/folders/that/do/not/fit/renderers/web/';file.data='appearance.ts';
     const at=(n,i)=>{const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);return r.getBoundingClientRect()},box=(n)=>n.parentElement.getBoundingClientRect();
     const inside=(n,i)=>{const a=at(n,i),b=box(n);return a.left>=b.left-1&&a.right<=b.right+1};
     const order=at(rest,rest.length-2).left<at(rest,rest.length-1).left,line=row.getBoundingClientRect();
     return {head:inside(text('src/'),0),start:inside(rest,0),end:inside(rest,rest.length-1),order,file:inside(file,file.length-1),height:Math.round(line.height),out:row.scrollWidth>Math.ceil(line.width)};
    })()`);
    assert.deepEqual(seen, {
      head: true,
      start: false,
      end: true,
      order: true,
      file: true,
      height: 32,
      out: false,
    });
  });

  test("一覧の行の段数は、画面の幅でなく一覧の幅で決まり、境界を動かしても左だけにしても従う", async () => {
    const t = await browser.tab(1280, 900);
    after(() => t.close());
    await opened(t, "SCR-000021");
    const wide = await look(t);
    assert.deepEqual(wide.rows, [32]);
    let now = wide;
    for (let i = 0; i < 20 && now.rows[0] === 32; i++)
      now = await look(t, "v.key('vertical','ArrowLeft')");
    // 一段に入らない幅では、同じ一覧のすべての行が二段になる。
    assert.equal(now.rows.length, 1);
    assert.ok(now.rows[0] >= 44 && now.rows[0] <= 56, `${now.rows}`);
    assert.deepEqual((await look(t, "v.choose(0)")).rows, [32]);
    assert.deepEqual((await look(t, "v.choose(1)")).rows, now.rows);
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });

  test("件数の多い一覧でも、監視と、出していない説明を行の数だけ作らず、境界を動かしても行を作り直さない", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    // 大きさと中身の変化の監視を、作った数で数える。
    await t.inject(
      "window.made=0;for(const k of ['ResizeObserver','MutationObserver']){const Own=window[k];window[k]=class extends Own{constructor(f){super(f);window.made++}}}",
    );
    const counted = async (more = "") => {
      await opened(t, "SCR-000021", "snow", more);
      await look(t);
      return t.run<number[]>(
        "[document.querySelectorAll('.system .list-item-choice').length,window.made,document.querySelectorAll('.system .list-item-choice [role=tooltip]').length]",
      );
    };
    const [few = 0, watched, hidden] = await counted(),
      [many = 0, ...rest] = await counted("&data=busy");
    assert.ok(many > few * 5, `${few} ${many}`);
    assert.deepEqual([hidden, ...rest], [0, watched, 0]);
    // 段数の境を越えない動きでは、幅だけが変わり、行の要素・属性・文字は変わらない。
    await t.run(
      "(()=>{window.changes=0;new MutationObserver(l=>{window.changes+=l.filter(x=>(x.target.parentElement??x.target).closest('.list-item-choice')).length}).observe(document.querySelector('.system'),{subtree:true,childList:true,attributes:true,characterData:true});return 1})()",
    );
    const before = await look(t),
      later = await look(t, "v.key('vertical','ArrowRight')");
    assert.notDeepEqual(later.sides, before.sides);
    assert.deepEqual(later.rows, before.rows);
    assert.equal(await t.run("window.changes"), 0);
    // 出していない説明も、触れれば現れ、ほかの操作で消える。
    const [x = 0, y = 0] = await t.run<number[]>(
      "(()=>{const r=[...document.querySelectorAll('.system .list-item-choice')].find(e=>e.checkVisibility()).getBoundingClientRect();return [r.left+r.width/3,r.top+r.height/2]})()",
    );
    await t.input("Mouse", { type: "mouseMoved", x, y });
    await t.until("document.querySelector('[role=tooltip]:popover-open')");
    assert.ok(
      await t.run<string>(
        "document.querySelector('[role=tooltip]:popover-open').textContent",
      ),
    );
    await t.key("Escape", 27);
    await t.until(
      "!document.querySelector('.system .list-item-choice [role=tooltip]')",
    );
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });

  test("選択を変えると、選択の変わった行だけを描き直し、描き直さなかった行も、いまの選択で働く", async () => {
    const t = await browser.tab(1440, 900);
    after(() => t.close());
    await opened(t, "SCR-000021", "snow", "&data=busy");
    await look(t);
    // 描き直した要素には、React が新しい入力を結び付ける。結び付けた入力が替わった行を数える。
    await t.run(
      `(()=>{const rows=()=>[...document.querySelectorAll('.system .list-item-choice')],given=(e)=>e[Object.keys(e).find(k=>k.startsWith('__reactProps$'))],
  settled=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r()),60)));
 window.drawn=async(act)=>{const all=rows(),was=all.map(given);if(!was.every(Boolean))throw Error('入力を読めない');act(all);await settled();const now=rows();return [now.length===all.length&&now.every((e,i)=>e===all[i]),all.filter((e,i)=>given(e)!==was[i]).length,document.querySelectorAll('.system .list-item-choice[aria-pressed=true]').length]}})()`,
    );
    const drawn = (act: string) =>
        t.run<[boolean, number, number]>(`window.drawn(${act})`),
      press = (i: number) => drawn(`(all)=>all[${i}].click()`);
    await press(3);
    // 前に選んでいた行と、選んだ行。
    assert.deepEqual(await press(5), [true, 2, 1]);
    await t.run(
      "([...document.querySelectorAll('.system button')].find(e=>e.textContent==='複数選択'&&e.checkVisibility()).click(),1)",
    );
    await look(t);
    assert.deepEqual(await press(7), [true, 1, 2]);
    // 一度も描き直していない行を押しても、先に選んだ行を残す。
    assert.deepEqual(await press(9), [true, 1, 3]);
    assert.deepEqual(await press(7), [true, 1, 2]);
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
});
