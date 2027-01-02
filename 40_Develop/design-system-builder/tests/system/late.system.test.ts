/**
 * @packageDocumentation
 * @responsibility 空けておく高さ（reserve）を書いた領域の中身が、見える所へ近づくまで作られず、一度作ったら残り、値をなくすか名前付きの操作を使うとすぐに作られ、監視が送る領域ごとに一つで、残らないことを、架空の製品で確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 見える所へ近づくまで待つ領域
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { area, clean } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import {
  minimal,
  names,
  partFiles,
  writeDefinitions,
} from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";

const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
after(clean);
/** 高さ 50px の中身を、40 個並べて送る部品。folded は畳む並び、now は待たずに作る一つ。current は、now があるときだけ求められる値。 */
const shelf = partFiles({
  ui: "UI-000901",
  namespace: names.ui,
  id: "CMP-000911",
  key: "Shelf",
  before:
    "import {all,attr,bind,choose,event,present,type Definition} from '@crdd/design'\nimport type {ShelfScope as Scope} from '@ui/Acme/Shelf'\n",
  definition: `{kind:'Components',owner:'Shelf',
types:{ShelfBox:{name:'text',folded:'boolean',reserve:'number?'}},
properties:{names:'text[]',word:'text',folded:{type:'boolean',default:false},now:{type:'text?'},more:{type:'text?'},
current:{type:'text',get:({now}:Scope)=>{if(now===undefined)throw Error('求められない値を、先に求めた');return now}},
boxes:{type:'ShelfBox[]',get:({names,folded,now}:Scope)=>names.map(name=>({name,folded,reserve:name===now?undefined:50}))}},
events:{onTake:{optional:true,args:['text']}},
styles:{Base:{extends:{from:'${names.sizer}.${names.core}',reason:'共通の寸法'},tokens:[attr('Container','Height','Value.200px')]}},
composition:{part:'Container',of:'@Region',props:{role:'Region',label:'棚'},appearance:{Scroll:'Vertical'},children:[
 {part:'Box',of:'@Region',each:{of:bind('boxes'),as:'box',key:bind('box.name')},props:{role:'Group',label:bind('box.name')},children:[
  {part:'Lid',of:'@Region',appearance:{Visibility:choose('box.folded','Collapsed')},children:[
   {part:'Inside',of:'@Region',props:{reserve:bind('box.reserve'),reserveLabel:bind('more')},children:[{part:'Thing',of:'@Region',appearance:{Height:{value:50,unit:'px'}},children:[{value:bind('box.name')},{value:bind('word')}]}]}
  ]},
  {part:'Take',of:'@Region',props:{role:'Button',label:'取る',onPress:event('onTake',bind('current'))},appearance:{Position:'Absolute'},children:[{value:bind('current'),when:all('box.folded',present('now'))}]}
 ]}
]}}`,
  sample: { properties: { names: ["甲"], word: "布" } },
});
const page = `import {useState} from 'react'
import {Shelf} from '@ui/${names.ui}/Shelf'
const all=Array.from({length:40},(_,i)=>'箱'+i)
export function Page(){const [p,set]=useState({names:all,word:'布'});Object.assign(window,{put:x=>set(old=>({...old,...x})),all});
return <div id="shelf">{p.gone?null:<Shelf names={p.names} word={p.word} folded={p.folded} now={p.now} more={p.more} onTake={x=>{window.taken=x}}/>}</div>}
`;
describe("見える所へ近づくまで、中身を作らない領域", { skip }, () => {
  const browser = shareBrowser("late-profile");
  let t: Tab, placed: string;
  before(async () => {
    const root = area("late-view");
    writeDefinitions(root, { ...minimal(), ...shelf });
    placed = await placedPage(root, "UI-000901", page, "late-page");
    t = await browser.tab();
    // 監視の数と、監視している要素を数える。
    await t.inject(
      "{const Real=IntersectionObserver;window.seen=new Map;window.IntersectionObserver=class extends Real{constructor(...x){super(...x);seen.set(this,new Set)}observe(e){seen.get(this).add(e);super.observe(e)}unobserve(e){seen.get(this)?.delete(e);super.unobserve(e)}disconnect(){seen.delete(this);super.disconnect()}}}",
    );
  });
  beforeEach(async () => {
    await t.open(placed);
    await t.until("document.querySelector('#shelf [role=region]')");
    await t.run(
      "window.room=document.querySelector('#shelf [role=region]');window.boxes=()=>[...room.querySelectorAll('[role=group]')];window.made=()=>boxes().flatMap((e,i)=>e.textContent?[i]:[]);window.rest=()=>new Promise(r=>setTimeout(r,150));1",
    );
  });
  after(async () => {
    await browser.close();
  });
  test("並びの項目の中の、まだ示さない値と、押したときに渡す値は、要るときまで求めない", async () => {
    await t.run("put({word:'紙'});rest()");
    assert.deepEqual(t.errors, []);
    assert.equal(
      await t.run(
        "(async()=>{put({now:'箱3'});await rest();room.querySelector('button').click();return taken})()",
      ),
      "箱3",
    );
  });
  test("見える範囲と、その次の一画面分だけを作り、残りは同じ高さを空けておく", async () => {
    const [made, height, watching] = await t.run<[number[], number, number[]]>(
      "rest().then(()=>[made(),room.scrollHeight,[...seen.values()].map(x=>x.size)])",
    );
    assert.deepEqual(made.slice(0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.ok(made.length <= 10, String(made));
    assert.equal(height, 2000);
    assert.deepEqual(watching, [40 - made.length]);
    // 格子の一列に収まると、横に送った間は、見える所の外と判断される。
    assert.equal(
      await t.run(
        "(()=>{const s=getComputedStyle(document.querySelector('[data-later]'));return [s.gridColumnStart,s.gridColumnEnd].join()})()",
      ),
      "1,-1",
    );
  });
  test("送ると近づいた分を作り、作った中身は、離れて戻っても同じ要素のまま残る", async () => {
    const r = await t.run<{ same: boolean; last: string; height: number }>(
      "(async()=>{await rest();const first=boxes()[0].querySelector('[class*=thing]')??boxes()[0].firstElementChild.firstElementChild.firstElementChild;first.mark=1;room.scrollTop=1e6;await rest();const last=boxes().at(-1).textContent;const old=boxes().at(-1).firstElementChild.firstElementChild.firstElementChild;room.scrollTop=0;await rest();return {same:first.isConnected&&first.mark===1&&old.isConnected,last,height:room.scrollHeight}})()",
    );
    assert.deepEqual(r, { same: true, last: "箱39布", height: 2000 });
  });
  test("すべて作り終えるか、部品を外すと、監視を残さない", async () => {
    assert.deepEqual(
      await t.run(
        "(async()=>{await rest();const before=seen.size;for(let y=0;y<2000;y+=200){room.scrollTop=y;await rest()}const all=[made().length,seen.size];return [before,all]})()",
      ),
      [1, [40, 0]],
    );
    await t.open(placed);
    await t.until("document.querySelector('#shelf [role=region]')");
    assert.deepEqual(
      await t.run(
        "(async()=>{const rest=()=>new Promise(r=>setTimeout(r,150));await rest();const before=seen.size;put({gone:true});await rest();return [before,seen.size]})()",
      ),
      [1, 0],
    );
  });
  test("高さをなくした一つは、離れていてもすぐに作り、戻しても作ったままにする", async () => {
    assert.deepEqual(
      await t.run(
        "(async()=>{await rest();const was=made().includes(30);put({now:'箱30'});await rest();const now=made().includes(30);put({now:undefined});await rest();return [was,now,made().includes(30),made().includes(29)]})()",
      ),
      [false, true, true, false],
    );
  });
  test("名前を付けた空きは、読み上げへ操作として示し、押すか焦点を受けると中身を作って、焦点をその領域に残す", async () => {
    assert.equal(
      await t.run(
        "rest().then(()=>room.querySelectorAll('[data-later][role]').length)",
      ),
      0,
    );
    await t.run(
      "window.gap=i=>boxes()[i].querySelector('[data-later]');window.kept=i=>boxes()[i].contains(document.activeElement)&&document.activeElement.textContent;put({more:'続き'});rest()",
    );
    assert.deepEqual(
      await t.run(
        "(async()=>{const e=gap(20),out=[e.getAttribute('role'),e.getAttribute('aria-label'),e.tabIndex];e.click();await rest();out.push(kept(20),!!gap(19));gap(39).focus();await rest();out.push(kept(39),!!gap(30));return out})()",
      ),
      ["button", "続き", -1, "箱20布", true, "箱39布", true],
    );
  });
  test("畳んで見えない中身は作らず、開いた後に、見える分だけを作る", async () => {
    await t.run("put({folded:true,names:all.map(x=>x+'改')});1");
    assert.deepEqual(
      await t.run(
        "(async()=>{await rest();const shut=made().length;put({folded:false});await rest();const open=made();return [shut,open[0],open.length>=4&&open.length<=12]})()",
      ),
      [0, 0, true],
    );
  });
  test("渡す値を変えると、作ってある中身も、後から作る中身も、新しい値で描く", async () => {
    assert.deepEqual(
      await t.run(
        "(async()=>{await rest();put({word:'紙'});await rest();const near=boxes()[0].textContent;room.scrollTop=1e6;await rest();return [near,boxes().at(-1).textContent]})()",
      ),
      ["箱0紙", "箱39紙"],
    );
  });
  test("描画の途中で、誤りも警告も出さない", () =>
    assert.deepEqual(t.errors, []));
});
