/**
 * @packageDocumentation
 * @responsibility 架空の製品の広い図を、どこからでもつかんで動かせ、動かしても文字を選ばず項目を押さず、編集・写し・自身で動く札の操作を妨げないことを、実際の入力で確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 組み込みの Canvas と hand の接続
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { area, clean } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import { expanse, withExpanse } from "../support/expanse.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";

const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
after(clean);
type Spot = { x: number; y: number };
describe("広い図の操作", { skip }, () => {
  const browser = shareBrowser("hand");
  let t: Tab, page: string;
  before(async () => {
    const root = area("hand");
    writeDefinitions(root, withExpanse());
    page = await placedPage(root, "UI-000901", expanse(80), "hand-page");
    t = await browser.tab(1000, 800);
  });
  after(async () => {
    await browser.close();
  });
  beforeEach(async () => {
    await t.open(page);
    await t.until("document.querySelector('.ui-canvas button')");
    await t.run(
      "window.plane=document.querySelector('.ui-canvas');plane.scrollTo(300,200);getSelection().selectAllChildren(document.querySelector('#above'))",
    );
  });
  const mouse = (type: string, at: Spot, more: object = {}) =>
      t.input("Mouse", {
        type,
        ...at,
        button: "left",
        buttons: type === "mouseReleased" ? 0 : 1,
        clickCount: 1,
        ...more,
      }),
    /** 名前の文字を持つ要素の、見えている中央。 */
    find = (text: string) =>
      t.run<Spot>(
        `(e=>{const r=e.getBoundingClientRect();return {x:r.x+Math.min(r.width,60)/2,y:r.y+r.height/2}})([...plane.querySelectorAll('*')].filter(e=>!e.children.length&&e.textContent==='${text}').find(e=>{const r=e.getBoundingClientRect(),p=plane.getBoundingClientRect();return r.y>p.y+4&&r.x>p.x+4&&r.right<p.right-20&&r.bottom<p.bottom-20}))`,
      ),
    scroll = () =>
      t.run<[number, number]>("[plane.scrollLeft,plane.scrollTop]"),
    drag = async (
      from: Spot,
      [x, y]: [number, number],
      more: object = {},
      end: object = {},
    ) => {
      await mouse("mousePressed", from, more);
      for (const k of [0.3, 0.7, 1])
        await mouse(
          "mouseMoved",
          { x: from.x + x * k, y: from.y + y * k },
          more,
        );
      await mouse(
        "mouseReleased",
        { x: from.x + x, y: from.y + y },
        { ...more, buttons: 0, ...end },
      );
    },
    click = async (at: Spot) => {
      await mouse("mousePressed", at);
      await mouse("mouseReleased", at);
    },
    /** 押した・動かした記録。描き終わるのを待って読む。 */
    log = () =>
      t.run<string[]>(
        "new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))).then(()=>[...document.querySelectorAll('[role=list][aria-label=記録]>*,ul[aria-label=記録]>*')].map(e=>e.textContent))",
      ),
    picked = () => t.run<string>("String(getSelection())"),
    idle = () =>
      t.run<boolean>(
        "!plane.hasAttribute('data-panning')&&!plane.hasAttribute('data-hand')",
      ),
    space = (type: "keyDown" | "keyUp") => t.press(type, " ", 32),
    scale = () =>
      t.run<number>(
        "new DOMMatrix(getComputedStyle(plane.querySelector('.ui-canvas-map')).transform).a",
      ),
    wheel = (at: Spot, more: object) =>
      mouse("mouseWheel", at, {
        button: "none",
        buttons: 0,
        deltaX: 0,
        deltaY: 0,
        ...more,
      }),
    touch = (type: string, ...points: Spot[]) =>
      t.input("Touch", {
        type,
        touchPoints: points.map((at, id) => ({ ...at, id })),
      });
  const places: [string, () => Promise<Spot>][] = [
    [
      "背景",
      async () => {
        const at = await find("札18");
        return { ...at, x: at.x + 160 };
      },
    ],
    ["札の名前", () => find("札18")],
    ["札の中の状態の表示", () => find("進行中")],
  ];
  for (const [name, at] of places)
    test(`${name}からつかんで動かせ、文字を選ばず、札を押さない`, async () => {
      const [x, y] = await scroll();
      await drag(await at(), [-70, -50]);
      assert.deepEqual(await scroll(), [x + 70, y + 50]);
      // 図の外で選んでいた文字は、そのまま残る。
      assert.equal(await picked(), "図の外の文");
      assert.deepEqual(await log(), []);
      assert.ok(await idle());
      // 直後の一回は、引いた所と同じでも、ふつうに押せる。二度押しとは数えない。
      const from = await at();
      await drag(from, [-20, 0]);
      await click({ x: from.x - 20, y: from.y });
      assert.equal(await scale(), 1);
      assert.equal((await log()).length, name === "背景" ? 0 : 1);
    });
  test("わずかな揺れは、押したこととして届く", async () => {
    const at = await find("札18"),
      was = await scroll();
    await drag(at, [2, 2]);
    assert.deepEqual([await scroll(), await log()], [was, ["札18"]]);
  });
  test("中ボタンと Space は、札や、自身で動く札の上でも、面を動かす", async () => {
    const [x, y] = await scroll();
    await drag(await find("札18"), [-40, -30], {
      button: "middle",
      buttons: 4,
    });
    assert.deepEqual(await scroll(), [x + 40, y + 30]);
    await t.run("plane.scrollTo(0,0);plane.focus()");
    await space("keyDown");
    assert.ok(await t.run("plane.hasAttribute('data-hand')"));
    await drag(await find("動かす"), [-25, -20]);
    assert.deepEqual(await scroll(), [25, 20]);
    // ハンドツールで押しただけでは、札を押さない。続けて押しても、二度押しとは数えない。
    for (const _ of [1, 2]) await click(await find("札9"));
    assert.equal(await scale(), 1);
    await space("keyUp");
    assert.deepEqual([await log(), await idle()], [[], true]);
    await click(await find("札9"));
    assert.deepEqual(await log(), ["札9"]);
  });
  test("札に焦点があるときの Space は札を押し、面を動かした後は押さない", async () => {
    const at = await find("札18");
    await click(at);
    assert.deepEqual(await log(), ["札18"]);
    const [x] = await scroll();
    await t.run(
      "window.kept=[];addEventListener('keyup',e=>kept.push(e.defaultPrevented))",
    );
    await space("keyDown");
    await space("keyUp");
    await space("keyDown");
    await drag(at, [-30, 0]);
    await space("keyUp");
    assert.deepEqual(await t.run("kept"), [false, true]);
    assert.deepEqual(await log(), ["札18", "札18"]);
    assert.equal((await scroll())[0], x + 30);
  });
  test("自身で動く札・写せる文字・入力欄は、それぞれの操作のままにする", async () => {
    await t.run("plane.scrollTo(0,0)");
    await drag(await find("動かす"), [30, 20]);
    assert.deepEqual(await log(), ["運ぶStart", "運ぶEnd"]);
    const at = await find("写せる文字の並び");
    await drag({ x: at.x - 25, y: at.y }, [45, 0]);
    assert.match(await picked(), /写せる/);
    const word = await t.run<Spot>(
      "(r=>({x:r.x+8,y:r.y+r.height/2}))(plane.querySelector('input').getBoundingClientRect())",
    );
    await click(word);
    await t.run(
      "(e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'あいうえお');e.dispatchEvent(new Event('input',{bubbles:true}))})(plane.querySelector('input'))",
    );
    await drag(word, [60, 0]);
    assert.ok(
      await t.run<boolean>(
        "(e=>e===document.activeElement&&e.selectionEnd>e.selectionStart)(plane.querySelector('input'))",
      ),
    );
    await t.key("1", 49);
    assert.deepEqual(await scroll(), [0, 0]);
  });
  test("図の外で離しても、捕捉・窓の焦点・離した知らせを失っても、つかんだままにならない", async () => {
    const at = await find("札18");
    await drag(at, [-60, -2000]);
    assert.ok(await idle());
    for (const lose of [
      "dispatchEvent(new Event('blur'))",
      "plane.releasePointerCapture(window.finger)",
      "document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))",
    ]) {
      await t.run(
        "plane.scrollTo(300,200);plane.addEventListener('pointerdown',e=>{window.finger=e.pointerId},true)",
      );
      const from = await find("札18");
      await mouse("mousePressed", from);
      await mouse("mouseMoved", { x: from.x - 30, y: from.y });
      assert.ok(await t.run("plane.hasAttribute('data-panning')"), lose);
      await t.run(lose);
      await mouse("mouseMoved", { x: from.x - 40, y: from.y });
      await t.until("!plane.hasAttribute('data-panning')");
      const was = await scroll();
      await mouse("mouseMoved", { x: from.x - 90, y: from.y });
      assert.deepEqual(await scroll(), was, lose);
      await mouse("mouseReleased", { x: from.x - 90, y: from.y });
      assert.deepEqual(await log(), [], lose);
    }
    // 離した知らせがないまま戻ってきた指。
    const from = await find("札18"),
      was = await scroll();
    await mouse("mousePressed", from);
    await mouse(
      "mouseMoved",
      { x: from.x - 30, y: from.y },
      { button: "none", buttons: 0 },
    );
    assert.deepEqual([await scroll(), await idle()], [was, true]);
  });
  test("ホイールは面を送り、拡縮は焦点のある間だけ、指した所を保って行う", async () => {
    const at = await find("札18");
    await wheel(at, { deltaY: 60 });
    await t.until("plane.scrollTop===260");
    await wheel(at, { deltaY: 40, modifiers: 8 });
    await t.until("plane.scrollLeft===340");
    assert.equal(await scale(), 1);
    await t.run("plane.focus({preventScroll:true})");
    const [x, y] = await scroll(),
      box = await t.run<[number, number]>(
        "(r=>[r.x,r.y])(plane.getBoundingClientRect())",
      );
    for (let i = 0; i < 6; i++) await wheel(at, { deltaY: -30, modifiers: 2 });
    await t.until(
      "new DOMMatrix(getComputedStyle(plane.querySelector('.ui-canvas-map')).transform).a>1.5",
    );
    const big = await scale(),
      [x2, y2] = await scroll(),
      local = [at.x - box[0], at.y - box[1]] as const;
    for (const [was, now, l] of [
      [x, x2, local[0]],
      [y, y2, local[1]],
    ] as const)
      assert.ok(Math.abs((now + l) / big - (was + l)) < 1.5);
  });
  test("二本指で拡縮し、一本を離しても位置が飛ばずに、残りの指で動かせる", async () => {
    const box = await t.run<[number, number]>(
        "(r=>[r.x,r.y])(plane.getBoundingClientRect())",
      ),
      p = (x: number, y: number): Spot => ({ x: box[0] + x, y: box[1] + y });
    await t.run(
      "window.lifted=0;plane.addEventListener('pointerup',()=>lifted++)",
    );
    await touch("touchStart", p(300, 200));
    await touch("touchStart", p(300, 200), p(400, 200));
    for (const by of [10, 20, 30])
      await touch("touchMove", p(300 - by, 200), p(400 + by, 200));
    await t.until(
      "new DOMMatrix(getComputedStyle(plane.querySelector('.ui-canvas-map')).transform).a>1.5",
    );
    const was = await scroll();
    // 一本だけを離す。
    await t.input("Touch", {
      type: "touchEnd",
      touchPoints: [{ ...p(430, 200), id: 1 }],
    });
    assert.equal(await t.run("window.lifted"), 1);
    assert.deepEqual(await scroll(), was);
    await touch("touchMove", p(250, 190));
    await touch("touchMove", p(230, 170));
    const near = (k: string, to: number) => `Math.abs(plane.${k}-${to})<2`;
    await t.until(
      `${near("scrollLeft", was[0] + 40)}&&${near("scrollTop", was[1] + 30)}`,
    );
    await touch("touchEnd");
    assert.deepEqual([await log(), await idle()], [[], true]);
  });
  test("指一本で札の上から引き続けられ、途中から二本にもでき、次の一回は押せる", async () => {
    const at = await find("札18"),
      by = (n: number, y = 0): Spot => ({ x: at.x - n, y: at.y - y }),
      near = (x: number, y: number) =>
        t.until(
          `Math.abs(plane.scrollLeft-${x})<2&&Math.abs(plane.scrollTop-${y})<2`,
        );
    await touch("touchStart", at);
    for (const n of [12, 30, 50, 80]) await touch("touchMove", by(n, n / 2));
    await near(380, 240);
    await touch("touchStart", by(80, 40), { x: at.x + 40, y: at.y - 40 });
    for (const n of [20, 40, 60])
      await touch("touchMove", by(80, 40), { x: at.x + 40 + n, y: at.y - 40 });
    await t.until(
      "new DOMMatrix(getComputedStyle(plane.querySelector('.ui-canvas-map')).transform).a>1.4",
    );
    await touch("touchEnd");
    assert.deepEqual([await log(), await idle()], [[], true]);
    await t.run("plane.focus({preventScroll:true})");
    await t.key("1", 49);
    await t.run("plane.scrollTo(300,200)");
    const to = await find("札18");
    await touch("touchStart", to);
    await touch("touchEnd");
    await t.until(
      "document.querySelector('[aria-label=記録]').children.length",
    );
    assert.deepEqual(await log(), ["札18"]);
  });
  test("拡縮の直後に送ってから拡縮しても、送った分は戻らない", async () => {
    const at = await find("札18");
    await t.run("plane.focus({preventScroll:true})");
    const tops = await t.run<[number, number]>(`(async()=>{
      const turn=(deltaY,ctrlKey)=>plane.dispatchEvent(new WheelEvent('wheel',{deltaY,ctrlKey,clientX:${at.x},clientY:${at.y},bubbles:true,cancelable:true})),
        drawn=()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
      turn(-10,true);await drawn();
      const was=plane.scrollTop;
      turn(150,false);plane.scrollTop+=150;
      turn(-1,true);await drawn();
      return [was,plane.scrollTop]})()`);
    assert.ok(tops[1] - tops[0] > 140, tops.join(" "));
  });
  test("右ボタンは面を動かさず、動かす間は、途中の札を光らせない", async () => {
    const at = await find("札18"),
      was = await scroll();
    await t.run(
      "window.menus=0;addEventListener('contextmenu',e=>{menus++;e.preventDefault()})",
    );
    await drag(at, [-40, -30], { button: "right", buttons: 2 });
    assert.deepEqual([await scroll(), await idle()], [was, true]);
    assert.equal(await t.run("menus"), 1);
    await mouse("mousePressed", at);
    for (const n of [20, 60])
      await mouse("mouseMoved", { x: at.x - n, y: at.y });
    assert.equal(
      await t.run("plane.querySelectorAll('.ui-canvas-map :hover').length"),
      0,
    );
    await mouse("mouseReleased", { x: at.x - 60, y: at.y });
  });
  test("指で軽く触れると札を押す", async () => {
    const at = await find("札18");
    await t.input("Touch", {
      type: "touchStart",
      touchPoints: [{ ...at, id: 0 }],
    });
    await t.input("Touch", {
      type: "touchMove",
      touchPoints: [{ x: at.x + 4, y: at.y + 3, id: 0 }],
    });
    await t.input("Touch", { type: "touchEnd", touchPoints: [] });
    // 触れたことは、少し遅れて、押したこととして届く。
    await t.until(
      "document.querySelector('[aria-label=記録]').children.length",
    );
    assert.deepEqual(await log(), ["札18"]);
  });
  test("キーは、面に焦点があるときに、動かす・拡縮・全体・原寸を受け持ち、Ctrl は受け取らない", async () => {
    await t.run("plane.focus({preventScroll:true})");
    const [x, y] = await scroll();
    await t.key("ArrowRight", 39);
    await t.key("ArrowDown", 40);
    assert.deepEqual(await scroll(), [x + 64, y + 64]);
    await t.key("+", 187);
    assert.equal(await scale(), 1.25);
    await t.key("-", 189);
    await t.key("-", 189);
    assert.equal(await scale(), 0.75);
    await t.key("0", 48);
    assert.ok((await scale()) < 0.5);
    await t.key("1", 49);
    assert.equal(await scale(), 1);
    assert.ok(
      await t.run<boolean>(
        "plane.dispatchEvent(new KeyboardEvent('keydown',{key:'+',ctrlKey:true,bubbles:true,cancelable:true}))",
      ),
    );
    assert.equal(await scale(), 1);
  });
  test("位置は、動きが止まってから一度だけ、置いた側へ伝わる", async () => {
    await t.until("document.body.textContent.includes('300 200 1.00')");
    await t.run(
      "window.turns=0;new MutationObserver(()=>turns++).observe(document.body,{characterData:true,childList:true,subtree:true})",
    );
    await drag(await find("札18"), [-70, -50]);
    await t.until("document.body.textContent.includes('370 250 1.00 false')");
    assert.equal(await t.run("turns"), 1);
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
});
