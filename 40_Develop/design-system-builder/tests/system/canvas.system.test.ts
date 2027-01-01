/**
 * @packageDocumentation
 * @responsibility 共通のキャンバスが、画面遷移を知らずに、線のない架空の部品の一覧だけで成り立つこと、マウス・指・キーでの移動と拡縮と選択、見本の操作と復帰、文書に置く量と写しの上限を、実際のブラウザーで確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope viewer/canvas の作業面・写し・見本の操作
 * @boundary リポジトリ内の一時領域と実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { build } from "vite";
import { builder, area, clean } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";

const skip = browserPath()
    ? false
    : "ブラウザーがない（CRDD_BROWSER で指定できる）",
  browser = shareBrowser("canvas"),
  from = (x: string) =>
    JSON.stringify(join(builder, "src/viewer/canvas", x).replaceAll("\\", "/")),
  /** 架空の部品。押した数を数え、重ねた表示を持つ。 */
  part = `import {pose} from ${from("pose.ts")};
const q=new URLSearchParams(location.search);
document.body.innerHTML='<h1>'+q.get('name')+'</h1><input value=""><button id="up">0</button><button id="over">重ねる</button><dialog>重ねた表示</dialog>';
document.querySelector('input').value='入力 '+q.get('name');
const up=document.querySelector('#up');up.onclick=()=>{up.textContent=String(Number(up.textContent)+1)};
document.querySelector('#over').onclick=()=>document.querySelector('dialog').showModal();
pose(q.get('pose'));`,
  host = `import {desk} from ${from("desk.ts")};
import css from ${from("canvas.css?inline")};
document.head.append(Object.assign(document.createElement('style'),{textContent:css}));
const chosen=[],d=desk(document.querySelector('#desk'),{chosen:x=>{chosen.push(x);if(x&&window.tells)d.tell()},search(){},hint:'部品'});
const part=(i,preview=true)=>({id:'p'+i,label:'部品 '+i,note:'架空',marks:[{text:'印 '+i,kind:'some'}],...(preview?{preview:{url:'part.html?name=p'+i,width:800,height:500}}:{})});
const many=n=>Array.from({length:Math.ceil(n/10)},(_,g)=>({id:'s'+g,label:'分類 '+g,items:Array.from({length:Math.min(10,n-g*10)},(_,i)=>part(g*10+i))}));
Object.assign(window,{d,chosen,show:(key,n)=>d.set({key,label:key,sections:many(n)}),
 link:()=>d.set({key:'linked',label:'線',sections:[{id:'a',label:'甲',items:[part(0,false),part(1,false)]}],links:[{id:'l',from:'p0',to:'p1',label:'続く',main:true,kind:'some',marks:[]}]})});
if(!location.hash)window.show('parts',6);`;
let page: string;
before(async () => {
  const dir = area("canvas");
  for (const [name, code] of [
    ["host", host],
    ["part", part],
  ] as const) {
    writeFileSync(join(dir, `${name}.ts`), code);
    await build({
      configFile: false,
      logLevel: "silent",
      root: dir,
      build: {
        outDir: join(dir, "out"),
        emptyOutDir: false,
        lib: {
          entry: join(dir, `${name}.ts`),
          formats: ["iife"],
          name,
          fileName: () => `${name}.js`,
        },
      },
    });
    writeFileSync(
      join(dir, "out", `${name}.html`),
      `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>${name}</title><style>body{margin:0}</style></head><body><div id="desk"></div><script src="${name}.js"></script></body></html>`,
    );
  }
  page = join(dir, "out", "host.html");
});
after(async () => {
  await browser.close();
  clean();
});
type View = { x: number; y: number; scale: number };
const opened = async (w = 1440, h = 900) => {
    const t = await browser.tab(w, h);
    await t.open(page);
    await t.until("document.querySelector('.cvItem')");
    return t;
  },
  view = (t: Tab) =>
    t.run<View>(
      "(m=>({x:m.e,y:m.f,scale:m.a}))(new DOMMatrix(getComputedStyle(document.querySelector('.cvWorld')).transform))",
    ),
  /** 項目の、画面の上での中央。 */
  middle = (t: Tab, id: string) =>
    t.run<{ x: number; y: number }>(
      `(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.querySelector('[data-item="${id}"]').getBoundingClientRect())`,
    ),
  mouse = (t: Tab, type: string, x: number, y: number, more: object = {}) =>
    t.input("Mouse", { type, x, y, button: "left", clickCount: 1, ...more }),
  click = async (t: Tab, x: number, y: number, clickCount = 1) => {
    await mouse(t, "mousePressed", x, y, { clickCount });
    await mouse(t, "mouseReleased", x, y, { clickCount });
  },
  chosen = (t: Tab) => t.run<string | null>("window.d.board.chosen?.id??null"),
  settled = (t: Tab) =>
    t.until("!document.querySelector('.cvBoard').classList.contains('moving')"),
  quiet = (t: Tab) => assert.deepEqual([t.errors, t.requests], [[], []]);

test("線のない架空の部品を、写しで並べ、一覧・選択・移動・拡縮ができる", {
  skip,
}, async () => {
  const t = await opened();
  await t.until("document.querySelectorAll('.cvFace iframe').length===6");
  // 写しは、スクリプトを動かさず、入力された値まで同じに見せる。
  const still = await t.run<string[]>(
    "(f=>[f.getAttribute('sandbox'),f.contentDocument.querySelector('input').value,String(f.contentDocument.scripts.length)])(document.querySelector('[data-item=p3] iframe'))",
  );
  assert.deepEqual(still, ["allow-same-origin", "入力 p3", "0"]);
  // 裏の枠は、作り終えたら残さない。
  assert.equal(await t.run("document.querySelectorAll('.cvStudio').length"), 0);
  assert.equal(await t.run("document.querySelectorAll('.cvLine').length"), 0);
  const p = await middle(t, "p1"),
    first = await view(t);
  await click(t, p.x, p.y);
  assert.equal(await chosen(t), "p1");
  assert.equal(
    await t.run("document.querySelector('.cvList [aria-current]').dataset.to"),
    "p1",
  );
  // 引いた後の指離しは、選択を変えない。
  const q = await middle(t, "p0"),
    was = await view(t);
  await mouse(t, "mousePressed", q.x, q.y);
  await mouse(t, "mouseMoved", q.x + 60, q.y + 40);
  await mouse(t, "mouseReleased", q.x + 60, q.y + 40);
  const moved = await view(t);
  assert.deepEqual(
    [Math.round(moved.x - was.x), Math.round(moved.y - was.y)],
    [60, 40],
  );
  assert.equal(await chosen(t), "p1");
  // ホイールは移動、Ctrl を添えると、指した所を動かさない拡縮。
  await mouse(t, "mouseWheel", q.x, q.y, { deltaX: 0, deltaY: 50 });
  await t.until(
    `Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.cvWorld')).transform).f-${moved.y - 50})<2`,
  );
  const before = await view(t),
    local = await t.run<{ x: number; y: number }>(
      `(r=>({x:${q.x}-r.x,y:${q.y}-r.y}))(document.querySelector('.cvBoard').getBoundingClientRect())`,
    );
  await mouse(t, "mouseWheel", q.x, q.y, {
    deltaX: 0,
    deltaY: -60,
    modifiers: 2,
  });
  await t.until(
    `new DOMMatrix(getComputedStyle(document.querySelector('.cvWorld')).transform).a>${before.scale * 1.05}`,
  );
  const near = await view(t),
    under = (v: View) => (local.x - v.x) / v.scale;
  assert.ok(Math.abs(under(before) - under(near)) < 1);
  // 何もない所を押すと、選択を外す。
  await t.run("window.d.board.fit()");
  await settled(t);
  const board = await t.run<{ x: number; y: number }>(
    "(r=>({x:r.x+6,y:r.y+6}))(document.querySelector('.cvBoard').getBoundingClientRect())",
  );
  await click(t, board.x, board.y);
  assert.equal(await chosen(t), null);
  assert.ok(first.scale > 0);
  quiet(t);
  await t.close();
});
test("キーだけで、項目を移り、拡縮し、選択を外せる", { skip }, async () => {
  const t = await opened();
  await t.run("document.querySelector('[data-pick=p0]').focus()");
  await t.key("ArrowRight", 39);
  const at = "document.activeElement.dataset.pick";
  assert.equal(await t.run(at), "p1");
  await t.key("Enter", 13);
  assert.equal(await chosen(t), "p1");
  const a = await view(t);
  await t.key("-", 189);
  assert.ok((await view(t)).scale < a.scale);
  await t.key("2", 50);
  assert.ok((await view(t)).scale > a.scale);
  await t.key("0", 48);
  await t.key("Escape", 27);
  assert.equal(await chosen(t), null);
  // キャンバスそのものの上では、矢印で表示位置を動かす。
  await t.run("document.querySelector('.cvBoard').focus()");
  const b = await view(t);
  await t.key("ArrowRight", 39);
  assert.ok((await view(t)).x < b.x);
  quiet(t);
  await t.close();
});
test("二度押しは、一度目の応答で図が動いても、押した項目を大きく示す", {
  skip,
}, async () => {
  const t = await opened();
  await t.run("window.tells=true");
  const p = await middle(t, "p2");
  await click(t, p.x, p.y);
  await click(t, p.x, p.y, 2);
  await settled(t);
  assert.equal(await chosen(t), "p2");
  const now = await middle(t, "p2"),
    center = await t.run<{ x: number; y: number }>(
      "(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.querySelector('.cvBoard').getBoundingClientRect())",
    );
  assert.ok(p.x - now.x > 50, `図が動いている ${p.x} → ${now.x}`);
  assert.ok(Math.hypot(now.x - center.x, now.y - center.y) < 2);
  assert.deepEqual(await t.run("window.chosen.map(x=>x?.id)"), ["p2"]);
  quiet(t);
  await t.close();
});
test("中ボタン・Space・指一本は、項目の上でも図を動かし、選択を変えない", {
  skip,
}, async () => {
  const t = await opened(),
    { x, y } = await middle(t, "p1"),
    by = async (move: () => Promise<void>) => {
      const was = await view(t);
      await move();
      const now = await view(t);
      assert.deepEqual(
        [Math.round(now.x - was.x), Math.round(now.y - was.y)],
        [-60, 40],
      );
      assert.equal(await chosen(t), null);
    },
    pull = async (more: object) => {
      await mouse(t, "mousePressed", x, y, more);
      await mouse(t, "mouseMoved", x - 20, y + 10, more);
      await mouse(t, "mouseMoved", x - 60, y + 40, more);
      await mouse(t, "mouseReleased", x - 60, y + 40, more);
    },
    touch = (type: string, ...touchPoints: object[]) =>
      t.input("Touch", { type, touchPoints });
  await by(() => pull({ button: "middle" }));
  await by(async () => {
    await t.run("document.querySelector('.cvBoard').focus()");
    await t.press("keyDown", " ", 32);
    await pull({});
    await t.press("keyUp", " ", 32);
  });
  await by(async () => {
    await touch("touchStart", { x, y });
    for (const k of [0.3, 0.6, 0.8, 1])
      await touch("touchMove", { x: x - 60 * k, y: y + 40 * k });
    await touch("touchEnd");
    await t.until(
      "new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(()=>f(true))))",
    );
  });
  quiet(t);
  await t.close();
});
test("線の名前は、置き直しても焦点を保ち、なくなるとキャンバスへ移す", {
  skip,
}, async () => {
  const t = await opened();
  await t.run("window.link()");
  await settled(t);
  await t.run("window.d.board.choose({kind:'link',id:'l'})");
  await t.until("document.querySelector('.cvLabel')");
  await t.run("document.querySelector('.cvLabel').focus()");
  const held = "document.activeElement.dataset.link??null";
  for (let i = 0; i < 2; i++) {
    const { scale } = await view(t);
    await t.key("+", 187);
    await settled(t);
    assert.ok((await view(t)).scale > scale);
    assert.equal(await t.run(held), "l");
  }
  const at = await t.run<{ x: number; y: number }>(
    "(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.querySelector('.cvLabel').getBoundingClientRect())",
  );
  await click(t, at.x, at.y);
  assert.deepEqual([await chosen(t), await t.run(held)], ["l", "l"]);
  await t.key("Escape", 27);
  assert.equal(await chosen(t), null);
  await t.run("window.d.board.choose({kind:'link',id:'l'})");
  await t.until("document.querySelector('.cvLabel')");
  await t.run("document.querySelector('.cvLabel').focus()");
  await t.run("window.show('parts',6)");
  assert.ok(await t.run("document.activeElement.matches('.cvBoard')"));
  quiet(t);
  await t.close();
});
test("見本は、操作を始めたときだけ動き、終えると元の位置・倍率・選択へ戻る", {
  skip,
}, async () => {
  const t = await opened(),
    run = (x: string) => t.run(x),
    live = "pose=live",
    up = "document.querySelector('#up')",
    press = async (name: string) =>
      run(
        `[...document.querySelectorAll('.cvBar button')].find(b=>b.textContent==='${name}').click()`,
      );
  assert.equal(
    await run("document.querySelector('.cvRun').disabled"),
    true,
    "選ぶまでは始められない",
  );
  await run("window.d.board.choose({kind:'item',id:'p2'})");
  await settled(t);
  const was = await view(t);
  await press("操作する");
  await t.until(up, live);
  assert.ok((await view(t)).scale > was.scale);
  await t.run(`${up}.click()`, live);
  assert.equal(await t.run(`${up}.textContent`, live), "1");
  await press("始めの状態に戻す");
  await t.until(`${up}.textContent==='0'`, live);
  // 見本が自分で使う Esc では終えず、使わない Esc で終える。
  await t.run(
    "focus(),document.querySelector('#over').focus(),document.querySelector('#over').click()",
    live,
  );
  await t.key("Escape", 27);
  await t.until("!document.querySelector('dialog').open", live);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await run("window.d.board.operating"), "p2");
  await t.key("Escape", 27);
  await t.until("!window.d.board.operating");
  await settled(t);
  await new Promise((r) => setTimeout(r, 100));
  const now = await view(t);
  for (const k of ["x", "y", "scale"] as const)
    assert.ok(Math.abs(now[k] - was[k]) < 0.5, `${k} ${now[k]} ≠ ${was[k]}`);
  assert.equal(await chosen(t), "p2");
  assert.equal(await run("document.querySelectorAll('.cvLive').length"), 0);
  quiet(t);
  await t.close();
});
test("図を替えて戻ると、それぞれの位置・倍率・選択を保つ", {
  skip,
}, async () => {
  const t = await opened();
  await t.run(
    "window.d.board.choose({kind:'item',id:'p4'});window.d.board.step(-1)",
  );
  const was = await view(t);
  await t.run("window.link()");
  // 線を選ぶと、両端を示す。
  await t.until("document.querySelector('.cvLine .ink')");
  assert.equal(await chosen(t), null);
  await t.run("window.d.board.choose({kind:'link',id:'l'})");
  assert.equal(
    await t.run("document.querySelectorAll('.cvLine.some.on').length"),
    1,
  );
  await t.run("window.show('parts',6)");
  assert.equal(await chosen(t), "p4");
  const now = await view(t);
  for (const k of ["x", "y", "scale"] as const)
    assert.ok(Math.abs(now[k] - was[k]) < 0.5, k);
  quiet(t);
  await t.close();
});
test("狭い画面では左右を閉じて始め、指二本で拡縮し、一度に一つだけ開く", {
  skip,
}, async () => {
  const t = await opened(390, 800),
    open =
      "[...document.querySelectorAll('.cvLeft,.cvRight')].filter(x=>!x.hidden).map(x=>x.className).join()",
    flip = (name: string) =>
      t.run(
        `[...document.querySelectorAll('.cvBar button')].find(b=>b.textContent==='${name}').click()`,
      );
  assert.equal(await t.run(open), "");
  await flip("一覧");
  assert.equal(await t.run(open), "cvLeft");
  await flip("詳細");
  assert.equal(await t.run(open), "cvRight");
  await flip("詳細");
  const a = await view(t),
    at = (by: number) => [
      { x: 195 - by, y: 300, id: 0 },
      { x: 195 + by, y: 300, id: 1 },
    ];
  await t.input("Touch", { type: "touchStart", touchPoints: at(40) });
  for (const by of [55, 70, 80])
    await t.input("Touch", { type: "touchMove", touchPoints: at(by) });
  await t.input("Touch", { type: "touchEnd", touchPoints: [] });
  assert.ok((await view(t)).scale > a.scale * 1.3);
  quiet(t);
  await t.close();
});
test("写しは、隠れた間の作りかけを失敗にせず、受け取れなかったものは一度だけ試し直し、同じ項目では作り直さない", {
  skip,
}, async () => {
  const t = await browser.tab(1440, 900);
  await t.open(page, "#later");
  await t.until("window.show");
  // 隠れた状態を作り、裏の枠が残らず、戻ると続きから作ることを見る。
  const hide = (on: boolean) =>
    t.run(
      `(Object.defineProperty(document,'hidden',{configurable:true,get:()=>${on}}),document.dispatchEvent(new Event('visibilitychange')),1)`,
    );
  // 試し直しは一度だけなので、一つの見本を三度隠しても写しができれば、失敗に数えていない。
  await t.run("window.show('parts',1)");
  for (let i = 0; i < 3; i++) {
    await t.until("document.querySelector('.cvStudio')");
    await hide(true);
    assert.equal(
      await t.run("document.querySelectorAll('.cvStudio').length"),
      0,
    );
    await hide(false);
  }
  await t.until("document.querySelectorAll('.cvFace iframe').length===1");
  await t.run("window.show('parts',6)");
  await t.until("document.querySelectorAll('.cvFace iframe').length===6");
  await t.run("window.kept=document.querySelector('.cvFace iframe')");
  await t.run("window.show('parts',6)");
  assert.equal(await t.run("window.kept.isConnected"), true);
  // 応えない見本は、ほかを待たせ続けず、二度目で諦める。
  await t.run(
    "window.opens=0;window.was=window.setTimeout;window.setTimeout=(f,n,...a)=>window.was(f,n===15000?300:n,...a);new MutationObserver(l=>l.forEach(x=>x.addedNodes.forEach(n=>{if(n.className==='cvStudio')window.opens++}))).observe(document.body,{subtree:true,childList:true});window.d.set({key:'none',label:'応えない',sections:[{id:'n',label:'n',items:[{id:'x',label:'x',preview:{url:'data:text/html,x',width:800,height:500}}]}]})",
  );
  await t.until(
    "document.querySelector('.cvFace')?.textContent==='見本を表示できません'",
  );
  assert.equal(await t.run("window.opens"), 2);
  await t.close();
});
test("項目が増えても、文書に置く項目・写しと、裏の枠の数は上限にとどまる", {
  skip,
}, async () => {
  const t = await opened();
  await t.run(
    "window.show('many',300);window.d.board.choose({kind:'item',id:'p0'});window.d.board.show({kind:'item',id:'p0'},true)",
  );
  await settled(t);
  const near = await t.run<number>("window.d.board.state.shown");
  assert.ok(near < 30, `拡大時の項目 ${near}`);
  await t.run("window.d.board.fit()");
  await settled(t);
  const state = await t.run<{ items: number; stills: number; copies: number }>(
    "window.d.board.state",
  );
  assert.equal(state.items, 300);
  assert.ok(state.stills <= 40, `写し ${state.stills}`);
  assert.ok(
    (await t.run<number>(
      "document.querySelectorAll('.cvStudio,.cvLive').length",
    )) <= 1,
  );
  quiet(t);
  await t.close();
});
