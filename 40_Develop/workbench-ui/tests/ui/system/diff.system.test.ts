/**
 * @packageDocumentation
 * @responsibility ソース管理で多くのファイルを選んだとき、差分の本文が見える所へ近づくまで作られず、まだ作っていない本文への移動・開閉・表示の切替・選択の解除が、本文を最初から作るときと同じに働き、検索とコピーが、本文を作らずに元の差分の全体へ届くことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの SCR-000021 の多件の見本と、Diff Viewer
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  clean,
  repository,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
  type Tab,
} from "../../../../design-system-builder/tests/support/browser.ts";

const helper = `window.v=(()=>{
const all=(q)=>[...document.querySelectorAll('.system '+q)],seen=(q)=>all(q).filter(e=>e.checkVisibility()),
 named=(n)=>seen('button,input').findLast(e=>(e.getAttribute('aria-label')??e.textContent).trim()===n),
 files=()=>all('.accordion-item:has(.diff-viewer-patch)'),
 room=()=>files()[0].closest('[data-scroll=Both],[data-scroll=Vertical]'),
 wait=(ms=200)=>new Promise(r=>setTimeout(r,ms)),
 top=(e)=>e.getBoundingClientRect().top-room().getBoundingClientRect().top,
 made=()=>files().flatMap((e,i)=>e.querySelector('.diff-viewer-range-row')?[i]:[]);
return {files,room,wait,top,made,
 press:async(n)=>{named(n).click();await wait()},
 choose:async(n)=>{for(let k=0;k<30&&!seen('.menu-item').length;k++){seen('.split-button-menu-button').at(-1).click();await wait(100)}seen('.menu-item').find(e=>e.textContent===n).click();await wait(400)},
 at:()=>{const a=document.activeElement,e=a.closest('.accordion-item');return [files().indexOf(e),Math.abs(top(a))<=12,a.classList.contains('diff-viewer-range-row')]},
}})();1`;
describe("多くのファイルの差分", {
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("diff-profile");
  let t: Tab;
  before(async () => {
    t = await browser.tab(1440, 900);
    await t.inject(
      "window.watching=0;{const Own=IntersectionObserver;window.IntersectionObserver=class extends Own{constructor(...x){super(...x);watching++}disconnect(){watching--;super.disconnect()}}}",
    );
  });
  beforeEach(async () => {
    await t.open(
      join(repository, "04_UI/Design_System/Screens/SCR-000021/index.html"),
      "?mode=preview&brand=crdd&theme=snow&scope=ui&data=busy",
    );
    await t.until("document.querySelector('.system .list-item-choice')");
    await t.run(helper);
    await t.run("v.press('複数選択').then(()=>v.choose('すべて選択'))");
  });
  after(async () => {
    await browser.close();
    clean();
  });
  const run = <T>(code: string) => t.run<T>(`(async()=>{${code}})()`);

  test("すべて選んでも、見出しと行数は全件分を、本文は見える所の近くだけを作り、監視は一つにする", async () => {
    const [files, heads, made, watching] = await run<number[]>(
      "return [v.files().length,v.files().filter(e=>/[+]\\d+ −\\d+/.test(e.textContent)).length,v.made().length,watching]",
    );
    assert.ok((files ?? 0) > 100, String(files));
    assert.equal(heads, files);
    assert.ok((made ?? 0) > 0 && (made ?? 0) * 4 < (files ?? 0), String(made));
    assert.equal(watching, 1);
  });
  test("見出しの増減の行数は、左右比較でも、変更の色で描き分ける", async () => {
    for (const split of [false, true]) {
      if (split) await run("await v.press('左右比較')");
      const [up, down, body] = await run<string[]>(
        "const up=v.files()[0].querySelector('.diff-viewer-increase'),down=v.files()[0].querySelector('.diff-viewer-decrease');return [up,down,up.parentElement].map(e=>getComputedStyle(e).color)",
      );
      assert.equal(new Set([up, down, body]).size, 3, `${up} ${down} ${body}`);
    }
  });
  test("まだ作っていない本文の変更とファイルへ、前後の操作で移り、焦点と位置を合わせる", async () => {
    // 末尾のファイルの見出しへ焦点を置いてから、前の変更へ移る。
    const r = await run<[boolean, unknown[], unknown[]]>(
      "const last=v.files().length-1,before=v.made().includes(last-1);v.files()[last].querySelector('button').click();await v.wait();await v.press('前の変更');const change=v.at();await v.press('次のファイル');return [before,[change[0]-last,...change.slice(1)],[v.at()[0]-last,v.made().includes(last)]]",
    );
    assert.equal(r[0], false);
    assert.equal(r[1][0], -1);
    assert.equal(r[1][2], true);
    assert.deepEqual(r[2], [0, true]);
  });
  test("離れた所へ送っても、本文ができる前後で、見ているファイルの位置が動かない", async () => {
    for (const wrap of [false, true]) {
      if (wrap) await run("await v.press('折り返し')");
      const moved = await run<number[]>(
        "const out=[];for(const p of [.9,.3,.6]){const o=v.room();o.scrollTop=o.scrollHeight*p;const e=v.files().find(e=>v.top(e)>=0),was=v.top(e);await v.wait();out.push(Math.abs(v.top(e)-was))}return out",
      );
      assert.ok(
        moved.every((x) => x <= 2),
        `${wrap} ${moved}`,
      );
    }
  });
  test("畳んだ差分は本文を作らず、開くと見える分を作り、作った本文は畳み直しても残る", async () => {
    await run("await v.choose('選択解除');await v.choose('すべて選択')");
    assert.deepEqual(
      await run(
        "const near=v.made().length;await v.press('すべて折り畳み');const o=v.room();o.scrollTop=o.scrollHeight;await v.wait();const shut=v.made().length;await v.press('すべて展開');const open=v.made().length;return [shut===near,open>=near,v.files().every(e=>e.querySelector('button').getAttribute('aria-expanded')==='true')]",
      ),
      [true, true, true],
    );
  });
  test("左右比較と行の折り返しを替えても、作った本文を新しい表示で描き、選択を解除すると監視を残さない", async () => {
    assert.deepEqual(
      await run(
        "const was=v.made();await v.press('左右比較');const now=v.made(),columns=getComputedStyle(v.files()[0].querySelector('.diff-viewer-piece')).gridTemplateColumns.split(' ').length;await v.choose('選択解除');return [was.every(i=>now.includes(i)),columns,v.files().length,watching]",
      ),
      [true, 6, 0, 0],
    );
  });
  test("同じ名前のファイルの内容が替わると、作ってある本文も、後から作る本文も、新しい内容で描く", async () => {
    assert.deepEqual(
      await run(
        "const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;height:400px;display:grid';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at),draw=(word)=>root.render(Design.jsx.jsx(Design.DiffViewer,{files:Array.from({length:60},(_,i)=>({path:'a/'+i+'.ts',lines:[{before:word+i,after:word+i+'x'}]}))})),files=()=>[...at.querySelectorAll('.accordion-item')],read=(i)=>files()[i].querySelector('.diff-viewer-code')?.textContent??'';draw('old');await v.wait(400);const first=read(0).includes('old0x'),later=read(59);draw('new');await v.wait(400);const now=read(0),room=files()[0].closest('[data-scroll=Both]');room.scrollTop=room.scrollHeight;await v.wait(400);const end=read(59);root.unmount();at.remove();return [first,later,now.includes('new0x'),now.includes('old'),end.includes('new59x'),end.includes('old')]",
      ),
      [true, "", true, false, true, false],
    );
  });
  /** 長い差分。複数の変更範囲と、変更なし・置き換え・追加・削除、幅の広い文字・タブ・長い行が混ざる。 */
  const long =
    "const hunk=(start,size,seed)=>({start:{before:start,after:start+seed},lines:Array.from({length:size},(_,i)=>{const t=(i%9?'':'\\t')+'行'.repeat((i*seed)%7)+'x'.repeat((i*13)%(50+seed))+i;return [{before:t,after:t},{before:t,after:t+'!'},{before:null,after:t},{before:t,after:null}][(i*seed)%5%4]})});const hunks=[hunk(1,63,1),hunk(980,300,2),hunk(20000,65,3)];const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;height:500px;display:grid;background:white;z-index:99';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at),show=(p)=>root.render(Design.jsx.jsx(Design.DiffViewer,{files:[{path:'a/long.ts',hunks}],ref:x=>{at.diff=x},...p})),q=(x)=>[...at.querySelectorAll('.diff-viewer-'+x)],room=()=>at.querySelector('.accordion-item').closest('[data-scroll=Both]'),real=(list)=>list.filter(e=>!e.closest('.diff-viewer-ruler')),whole=async()=>{room().scrollTop=0;for(let n=0;n<400&&at.querySelector('[data-later]');n++){room().scrollTop+=400;await v.wait(20)}};";
  test("長い差分は、変更範囲の見出しを保ったまま区切って作り、行・番号・記号と、区切りをまたぐ列の位置を変えない", async () => {
    for (const variant of ["Primary", "Split"])
      for (const wrap of [false, true]) {
        const r = await run<{
          first: number;
          ranges: number;
          same: boolean;
          columns: number;
          width: number;
          gaps: number;
        }>(
          `${long}show({variant:'${variant}',wrap:${wrap}});await v.wait(400);const width=q('code')[0].getBoundingClientRect().width,first=real(q('line')).length,ranges=q('range-row').length;await whole();await v.wait();
const split=${variant === "Split"},want=[];for(const h of hunks){let b=h.start.before,a=h.start.after;for(const x of h.lines){const same=x.before!==null&&x.before===x.after,o=x.before===null?'':b++,n=x.after===null?'':a++;
 if(split){if(x.before!==null)want.push([o,same?' ':'−',x.before]);if(x.after!==null)want.push([n,same?' ':'+',x.after])}
 else if(same)want.push([o,n,' ',x.before]);else{if(x.before!==null)want.push([o,'','−',x.before]);if(x.after!==null)want.push(['',n,'+',x.after])}}}
const got=real(q('line')).map(e=>[...e.children].map(c=>c.textContent));
const lefts=new Map;for(const e of real(q('line'))){const box=e.getBoundingClientRect(),side=split&&box.left>at.getBoundingClientRect().left+20&&e.previousElementSibling?.getBoundingClientRect().top===box.top?'後':split&&box.left>100?'後':'前';for(const [i,c] of [...e.children].entries()){const k=side+i;(lefts.get(k)??lefts.set(k,new Set).get(k)).add(Math.round(c.getBoundingClientRect().left))}}
const blocks=q('code')[0].children,gaps=[...blocks].slice(1).filter((e,i)=>Math.abs(e.getBoundingClientRect().top-blocks[i].getBoundingClientRect().bottom)>.5).length;
const out={first,ranges,same:JSON.stringify(got)===JSON.stringify(want.map(r=>r.map(String))),columns:Math.max(...[...lefts.values()].map(x=>x.size)),width:Math.abs(q('code')[0].getBoundingClientRect().width-width),gaps};root.unmount();at.remove();return out`,
        );
        const why = `${variant} ${wrap} ${JSON.stringify(r)}`;
        assert.ok(r.first > 0 && r.first < 300, why);
        assert.equal(r.ranges, 3, why);
        assert.ok(r.same, why);
        assert.equal(r.columns, 1, why);
        assert.ok(r.width <= 1, why);
        assert.equal(r.gaps, 0, why);
      }
  });
  test("長い差分で、まだ作っていない変更範囲へ移って焦点を置き、区切りをまたぐ選択を順序どおりに写す", async () => {
    assert.deepEqual(
      await run(
        `${long}show({});await v.wait(400);at.diff.move('change',1);await v.wait();at.diff.move('change',1);await v.wait();at.diff.move('change',1);await v.wait();const a=document.activeElement,top=Math.abs(a.getBoundingClientRect().top-room().getBoundingClientRect().top),last=a===q('range-row')[2],made=!!a.nextElementSibling.querySelector('.diff-viewer-line:not(.diff-viewer-ruler *)');
await whole();await v.wait();const pieces=q('piece'),s=getSelection(),texts=e=>real([...e.querySelectorAll('.diff-viewer-line')]).map(x=>x.lastElementChild);s.setBaseAndExtent(texts(pieces[1]).at(-2),0,texts(pieces[2])[1],texts(pieces[2])[1].childNodes.length);const copied=s.toString().split('\\n').map(x=>x.trim()).filter(Boolean),want=[...texts(pieces[1]).slice(-2),...texts(pieces[2]).slice(0,2)].map(x=>x.textContent.trim());s.removeAllRanges();root.unmount();at.remove();return [last,top<=2,made,JSON.stringify(copied)===JSON.stringify(want)||[copied,want]]`,
      ),
      [true, true, true, true],
    );
  });
  test("長い差分は、横に送った後に縦へ送っても、見える区切りを作り残さない", async () => {
    assert.deepEqual(
      await run(
        "const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;height:500px;display:grid';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at);root.render(Design.jsx.jsx(Design.DiffViewer,{files:[{path:'a/b.ts',lines:Array.from({length:600},(_,i)=>({before:'x'.repeat(400)+i,after:'x'.repeat(400)+i}))}]}));await v.wait(400);const patch=at.querySelector('.diff-viewer-patch'),room=at.querySelector('.accordion-item').closest('[data-scroll=Both]');patch.scrollLeft=400;await v.wait();room.scrollTop=4000;await v.wait(400);const box=room.getBoundingClientRect(),left=[...at.querySelectorAll('[data-later]')].filter(e=>{const r=e.getBoundingClientRect();return r.bottom>box.top&&r.top<box.bottom}).length;const out=[patch.scrollLeft,room.scrollTop,left];root.unmount();at.remove();return out",
      ),
      [400, 4000, 0],
    );
  });
  test("折り返しているときも、次の変更へ続けて移ると、本文ができた後まで上端がずれない", async () => {
    for (const variant of ["Primary", "Split"]) {
      const off = await run<number[]>(
        `const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;width:700px;height:500px;display:grid';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at);root.render(Design.jsx.jsx(Design.DiffViewer,{variant:'${variant}',wrap:true,files:[{path:'a/b.ts',hunks:Array.from({length:10},(_,h)=>({start:{before:1+h*400,after:1+h*400},lines:Array.from({length:150},(_,i)=>{const t='word '.repeat(i%40)+i;return {before:t,after:i%7?t:t+'!'}})}))}],ref:x=>{at.diff=x}}));await v.wait(400);const room=at.querySelector('.accordion-item').closest('[data-scroll=Both]'),out=[];for(let i=0;i<7;i++){at.diff.move('change',1);await v.wait(500);out.push(Math.abs(document.activeElement.getBoundingClientRect().top-room.getBoundingClientRect().top))}root.unmount();at.remove();return out`,
      );
      assert.ok(
        off.every((x) => x <= 2),
        `${variant} ${off}`,
      );
    }
  });
  test("長さの違う変更範囲とファイルへ、前へも次へも続けて移り、本文ができた後まで上端がずれない", async () => {
    // 129行は、最後の区切りが1行だけになる。5行は、区切りが見える範囲にいくつも入る。
    for (const [unit, hunks, size] of [
      ["change", 8, 129],
      ["change", 60, 5],
      ["file", 1, 200],
    ] as const)
      for (const wrap of [false, true]) {
        const off = await run<number[]>(
          `const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;width:700px;height:500px;display:grid';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at);root.render(Design.jsx.jsx(Design.DiffViewer,{wrap:${wrap},files:Array.from({length:${unit === "file" ? 6 : 1}},(_,f)=>({path:'a/b'+f+'.ts',hunks:Array.from({length:${hunks}},(_,h)=>({start:{before:1+h*400,after:1+h*400},lines:Array.from({length:${size}},(_,i)=>{const t='word '.repeat(25+(i+h)%20)+i;return {before:t,after:i%7?t:t+'!'}})}))})),ref:x=>{at.diff=x}}));await v.wait(400);const room=at.querySelector('.accordion-item').closest('[data-scroll=Both]'),out=[],go=async(step)=>{at.diff.move('${unit}',step);await v.wait(400);const e=document.activeElement,box=(${unit === "file"}?e.closest('.accordion-item'):e).getBoundingClientRect();out.push(Math.round(Math.abs(box.top-room.getBoundingClientRect().top)))};for(let i=0;i<4;i++)await go(1);room.scrollTop=room.scrollHeight*.9;await v.wait(300);for(let i=0;i<2;i++)await go(-1);root.unmount();at.remove();return out`,
        );
        assert.ok(
          off.every((x) => x <= 2),
          `${unit} ${hunks}×${size} 折り返し ${wrap} ${off}`,
        );
      }
  });
  /** 探す語が、先頭・長い差分の途中・閉じたファイル・最後の一行の遠い右にある差分。 */
  const spread =
    "window.clips=[];window.refused=window.clipless=false;Object.defineProperty(navigator,'clipboard',{configurable:true,get:()=>window.clipless?undefined:{writeText:async x=>{if(window.refused)throw Error('写せない');clips.push(x)}}});const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;width:900px;height:500px;display:grid;background:white;z-index:99';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at),told=[],draw=(p)=>root.render(Design.jsx.jsx(Design.DiffViewer,{...p,ref:x=>{at.diff=x},onStatusChange:x=>{at.state=x},onCopied:x=>told.push(x)}));const lines=(n,f)=>Array.from({length:n},(_,i)=>f(i)),files=[{path:'a/1.ts',hunks:[{start:{before:8,after:9},lines:[{before:'\tFoo  foo',after:'\tFoo  foo'},{before:'old foo',after:'new foo'},{before:null,after:''},{before:'',after:''},{before:'İl FOO',after:null}]}]},...lines(20,i=>({path:'b/'+i+'.ts',lines:lines(300,j=>({before:'x'+j,after:'x'+j}))})),{path:'z/last.ts',lines:lines(500,j=>({before:'y'+j,after:j===400?'y'.repeat(300)+' foo!':'y'+j}))}];const made=()=>at.querySelectorAll('.diff-viewer-piece').length-at.querySelectorAll('.diff-viewer-piece>[data-later]').length,here=()=>{const all=[...at.querySelectorAll('.code-viewer-single-match')],on=all.filter(x=>getComputedStyle(x).outlineStyle!=='none'),e=on.length===1?on[0]:undefined,r=e?.getBoundingClientRect(),o=at.querySelector('.accordion-item')?.closest('[data-scroll=Both]')?.getBoundingClientRect();return [at.state.current,at.state.matches,e?.closest('.code-viewer-single').textContent.slice(-8),!!r&&r.top>=o.top-1&&r.bottom<=o.bottom+1&&r.left>=o.left-1&&r.right<=o.right+1,e?[...e.closest('.code-viewer-single').querySelectorAll('.code-viewer-single-match')].indexOf(e):-1]};";
  test("本文の検索は、閉じたファイルとまだ作っていない所も数え、統合・左右・折り返しで同じ順に移り、移った先だけを作る", async () => {
    for (const variant of ["Primary", "Split"])
      for (const wrap of [false, true]) {
        const r = await run<{
          start: unknown[];
          stops: unknown[][];
          made: number;
          open: number;
        }>(
          `${spread}draw({files,variant:'${variant}',wrap:${wrap},query:' FOO '});await v.wait(300);at.diff.collapseAll();await v.wait();const was=made(),start=[at.state.current,at.state.matches,at.querySelectorAll('.code-viewer-single-match').length],stops=[];for(const d of [1,1,1,1,1,1,1,-1]){at.diff.find(d);await v.wait(300);stops.push(here())}const out={start,stops,made:made()-was,open:at.state.open};root.unmount();at.remove();return out`,
        );
        const why = `${variant} ${wrap} ${JSON.stringify(r)}`;
        assert.deepEqual(r.start, [0, 6, 0], why);
        assert.deepEqual(
          r.stops.map((x) => x[0]),
          [1, 2, 3, 4, 5, 6, 1, 6],
          why,
        );
        assert.deepEqual(
          r.stops.slice(0, 6).map((x) => x[2]),
          ["Foo  foo", "Foo  foo", "old foo", "new foo", "İl FOO", "yyy foo!"],
          why,
        );
        assert.deepEqual(
          r.stops.slice(0, 6).map((x) => x[4]),
          [0, 1, 0, 0, 0, 0],
          why,
        );
        assert.ok(
          r.stops.every((x) => x[1] === 6 && x[3] === true),
          why,
        );
        assert.equal(r.open, 2, why);
        assert.ok(r.made < 10, why);
      }
  });
  test("検索の途中で語・内容・選択が替わると、前の結果を残さない", async () => {
    assert.deepEqual(
      await run(
        `${spread}const shown=()=>[at.state.current,at.state.matches,at.querySelectorAll('.code-viewer-single-match').length],out=[];draw({files,query:'foo'});await v.wait(300);at.diff.find(-1);await v.wait();out.push(shown()[0]);draw({files:files.map((f,i)=>i?f:{...f,hunks:[{...f.hunks[0],lines:[{before:null,after:'foo'}]}]}),query:'foo'});await v.wait();out.push(shown());at.diff.find(1);await v.wait();draw({files,query:'x299'});await v.wait();out.push(shown());draw({files,query:'無い語'});await v.wait();at.diff.find(1);await v.wait();out.push(shown());draw({files:[],query:'foo'});await v.wait();at.diff.find(1);at.diff.copyAll();at.diff.focusMatch();await v.wait();out.push(shown());draw({files,query:'  '});await v.wait();out.push(shown());root.unmount();at.remove();return out`,
      ),
      [6, [0, 2, 0], [0, 20, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    );
  });
  test("一致した行へ移ると、離れた所へ送った後も、閉じた後も、見える所へ戻して焦点を置く", async () => {
    for (const variant of ["Primary", "Split"]) {
      const r = await run<unknown[]>(
        `${spread}draw({files,variant:'${variant}',query:'foo'});await v.wait(300);at.diff.find(-1);await v.wait(300);const room=at.querySelector('.accordion-item').closest('[data-scroll=Both]'),out=[],look=()=>{const a=document.activeElement;return [a.classList.contains('diff-viewer-hit-line'),a.textContent.includes('foo!'),a.getAttribute('aria-label'),here()[3]]};room.scrollTop=0;room.scrollLeft=0;await v.wait();out.push(here()[3]);at.diff.focusMatch();await v.wait(300);out.push(look());at.diff.collapseAll();await v.wait();at.diff.focusMatch();await v.wait(300);out.push(look(),at.state.open);root.unmount();at.remove();return out`,
      );
      const back = [true, true, "一致した行（6 / 6 件）", true];
      assert.deepEqual(r, [false, back, back, 1], variant);
    }
  });
  test("いま見ているファイルは、ほかのファイルが増減しても替わらず、なくなると決まらない", async () => {
    assert.deepEqual(
      await run(
        `${spread}const few=['a','b','c'].map(path=>({path,lines:[{before:null,after:path}]})),out=[],put=async x=>{draw({files:x});await v.wait();at.diff.copyFile();await v.wait(50);out.push([at.state.path,clips.at(-1)])};draw({files:few});await v.wait();at.diff.move('file',1);await v.wait();at.diff.move('file',1);await v.wait();await put(few);await put([{path:'x',lines:[]},...few]);await put(few.slice(1));clips.push('');await put([few[0],few[2]]);draw({files:[{path:'空.bin'}]});await v.wait();at.diff.copyAll();await v.wait(50);out.push(clips.at(-1));root.unmount();at.remove();return out`,
      ),
      [...Array(3).fill(["b", "b\n@@ -1 +1 @@\n+b\n"]), [null, ""], "空.bin\n"],
    );
  });
  test("差分のコピーは、表示の形・開閉・描いたかどうかによらず元の差分から作り、本文を作らず、写せなかったことも知らせる", async () => {
    for (const p of ["variant:'Primary'", "variant:'Split',wrap:true"]) {
      const r = await run<unknown[]>(
        `${spread}draw({files,${p},query:'foo'});await v.wait(300);at.diff.collapseAll();await v.wait();const was=made();at.diff.copyAll();await v.wait(50);const now=made();at.diff.move('file',1);await v.wait();const path=at.state.path;at.diff.copyFile();await v.wait(50);window.refused=true;at.diff.copyFile();await v.wait(50);window.clipless=true;at.diff.copyFile();await v.wait(50);const want=files.map(f=>{const h=f.hunks??[{start:{before:1,after:1},lines:f.lines}];let s=f.path+'\\n';for(const x of h){s+='@@ -'+x.start.before+' +'+x.start.after+' @@\\n';for(const l of x.lines){if(l.before===l.after)s+=' '+l.before+'\\n';else{if(l.before!==null)s+='-'+l.before+'\\n';if(l.after!==null)s+='+'+l.after+'\\n'}}}return s});const out=[was===now,clips[0]===want.join('\\n'),clips[1]===want[files.findIndex(f=>f.path===path)],clips.length,told,want[0]];root.unmount();at.remove();return out`,
      );
      assert.deepEqual(
        r,
        [
          true,
          true,
          true,
          2,
          [true, true, false, false],
          "a/1.ts\n@@ -8 +9 @@\n \tFoo  foo\n-old foo\n+new foo\n+\n \n-İl FOO\n",
        ],
        p,
      );
    }
  });
  test("まだ作っていない続きへ、キーの送りでも、読み上げから使う操作でも届き、焦点を失わない", async () => {
    await run(
      `${spread}window.held={at,root};draw({files:[files.at(-1)]});await v.wait(300);const room=at.querySelector('.accordion-item').closest('[data-scroll=Both]');held.room=room;held.gaps=()=>[...at.querySelectorAll('.diff-viewer-piece>[data-later]')];room.focus();held.was=held.gaps().length`,
    );
    for (let i = 0; i < 6; i++) await t.key("PageDown", 34);
    const r = await run<unknown[]>(
      "await v.wait(500);const {at,room,gaps}=held,out=[document.activeElement===room,room.scrollTop>0,gaps().length<held.was];const e=gaps().at(-1);out.push(e.getAttribute('role'),e.getAttribute('aria-label'));e.focus();await v.wait(300);const a=document.activeElement;out.push(e.isConnected,a.classList.contains('diff-viewer-piece'),/y499/.test(a.textContent));held.root.unmount();at.remove();return out",
    );
    assert.deepEqual(r, [
      true,
      true,
      true,
      "button",
      "449 行目からの続きを表示（z/last.ts）",
      false,
      true,
      true,
    ]);
  });
  test("画面の検索欄は、Enter と Shift＋Enter で前後へ移っても焦点を保ち、件数を知らせ、Esc で閉じて元の操作へ戻る", async () => {
    const type = (x: string) =>
        run(
          `const i=document.activeElement;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'${x}');i.dispatchEvent(new Event('input',{bubbles:true}));await v.wait()`,
        ),
      state = () =>
        run<string[]>(
          "const a=document.activeElement;return [a.type==='search'?'検索欄':a.getAttribute('aria-label'),[...document.querySelectorAll('.system [role=group][aria-label=\"差分の本文を検索\"] [role=status]')].find(e=>e.checkVisibility())?.textContent??'']",
        );
    // 欄と操作は同じ名前を持つ。操作のほうを押す。
    const toggle = () =>
      run(
        "[...document.querySelectorAll('.system button[aria-label=\"差分の本文を検索\"]')].find(e=>e.checkVisibility()).click();await v.wait()",
      );
    const total = await run<number>(
      "await v.press('差分の本文を検索');return v.files().length",
    );
    await type("const limit");
    const [, first = ""] = await state();
    assert.ok(Number.parseInt(first, 10) >= total, first);
    const all = Number.parseInt(first, 10);
    for (const [back, want] of [
      [false, 1],
      [false, 2],
      [true, 1],
      [true, all],
    ] as const) {
      await run(
        `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:${back},bubbles:true,cancelable:true}));await v.wait(400)`,
      );
      assert.deepEqual(await state(), ["検索欄", `${want} / ${all} 件`]);
    }
    // 差分の本文の検索は、一覧の絞り込みを変えない。
    assert.equal(await run("return v.files().length"), total);
    assert.deepEqual(
      await run(
        "await v.press('一致した行へ移る');const a=document.activeElement;return [a.classList.contains('diff-viewer-hit-line'),a.textContent.includes('const limit')]",
      ),
      [true, true],
    );
    await toggle();
    assert.deepEqual(await state(), ["差分の本文を検索", ""]);
    await toggle();
    await type("limit");
    await t.key("Escape", 27);
    await run("await v.wait()");
    assert.deepEqual(await state(), ["差分の本文を検索", ""]);
  });
  test("画面からのコピーは、選んだ全ファイルの差分を写し、写せたかを知らせる", async () => {
    assert.deepEqual(
      await run(
        "window.clips=[];window.refused=false;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>{if(refused)throw Error('写せない');clips.push(x)}}});const says=x=>[...document.querySelectorAll('.system [role=status]')].some(e=>e.checkVisibility()&&e.textContent===x),n=v.made().length;await v.press('差分をコピー');const ok=says('差分をコピーしました'),count=(clips[0].match(/^@@ /gm)??[]).length>=v.files().length;refused=true;await v.press('差分をコピー');return [ok,count,says('差分をコピーできませんでした。クリップボードの利用が、ブラウザーで許可されているかを確かめてください。'),v.made().length===n]",
      ),
      [true, true, true, true],
    );
  });
  test("続けてコピーしても、そのたびに知らせる", async () => {
    const r = await run<[number, string[]]>(
      "window.clips=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>{clips.push(x)}}});await v.press('差分をコピー');const e=[...document.querySelectorAll('.system [role=status]')].find(e=>e.checkVisibility()&&e.textContent==='差分をコピーしました'),seen=[],o=new MutationObserver(()=>seen.push(e.textContent));o.observe(e,{childList:true,subtree:true,characterData:true});await v.press('差分をコピー');o.disconnect();return [clips.length,seen]",
    );
    assert.equal(r[0], 2);
    assert.deepEqual(r[1], ["", "差分をコピーしました"]);
  });
  test("検索中は、変換中のキーで移らず終えず、空白だけでは探さず、選択の替わらない絞り込みで位置を失わず、選択をなくしても焦点を失わない", async () => {
    const r = await run<unknown[]>(
      "const see=s=>[...document.querySelectorAll('.system '+s)].filter(e=>e.checkVisibility()),name='差分の本文を検索',box=()=>see('[role=group][aria-label=\"'+name+'\"]')[0],said=()=>box()?.querySelector('[role=status]').textContent,type=async(i,x)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,x);i.dispatchEvent(new Event('input',{bubbles:true}));await v.wait(300)},key=async(init)=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,...init}));await v.wait(300)},out=[];see('button[aria-label=\"'+name+'\"]')[0].click();await v.wait();const i=document.activeElement,words=[],o=new MutationObserver(()=>words.push(said()));o.observe(box().querySelector('[role=status]'),{childList:true,subtree:true,characterData:true});await type(i,'const');o.disconnect();out.push(words.length>0&&!words.includes('一致なし'));await type(i,'  ');out.push(said());await type(i,'const limit');await key({key:'Enter'});await key({key:'Enter'});const two=said();out.push(/^2 \\/ /.test(two));await key({key:'Enter',isComposing:true});await key({key:'Enter',keyCode:229});await key({key:'Escape',isComposing:true});out.push(said()===two);const filter=see('input[type=search]').find(x=>x!==i),path=v.files()[0].textContent;await type(filter,'.');out.push(said()===two);await type(filter,'どれにも合わない');out.push(v.files().length,said());i.focus();await key({key:'Escape'});const a=document.activeElement;out.push(!!box(),a.checkVisibility()&&a.matches('[data-scroll=Both]'));await type(filter,'');return out",
    );
    assert.deepEqual(r, [
      true,
      "",
      true,
      true,
      true,
      0,
      "一致なし",
      false,
      true,
    ]);
  });
  test("幅だけを決める行は、色を付けず、同じ本文を重ねず、折り返すときは本文を持たない", async () => {
    assert.deepEqual(
      await run(
        "const at=document.createElement('div');at.style.cssText='position:fixed;inset:0;height:500px;display:grid';document.querySelector('.system').append(at);const root=Design.dom.createRoot(at),read=async(wrap)=>{root.render(Design.jsx.jsx(Design.DiffViewer,{wrap,files:[{path:'a/b.ts',lines:Array.from({length:200},(_,i)=>{const t='const a='+'x'.repeat(i);return {before:t,after:t}})}]}));await v.wait(400);const e=at.querySelector('.diff-viewer-ruler');const kinds=(x)=>new Set([...x.querySelectorAll('*')].map(c=>getComputedStyle(c).color)).size;return [(e.textContent.match(/const a=x{199}/g)??[]).length,kinds(e)<kinds(e.nextElementSibling)]};const out=[await read(false),await read(true)];root.unmount();at.remove();return out",
      ),
      [
        [1, true],
        [0, true],
      ],
    );
  });
  test("焦点を受ける送る領域は、どの一覧でも名前を持つ", async () => {
    for (const view of ["作業ツリー", "変更レビュー", "コミット履歴"]) {
      const names = await run<string[]>(
        `[...document.querySelectorAll('.system [role=tab]')].find(e=>e.textContent==='${view}').click();await v.wait(500);return [...document.querySelectorAll('.system [data-scroll]')].filter(e=>e.tabIndex===0&&e.checkVisibility()).map(e=>e.getAttribute('aria-label')??(e.getAttribute('aria-labelledby')??'').split(' ').map(i=>document.getElementById(i)?.textContent??'').join(''))`,
      );
      assert.ok(names.length > 0 && names.every(Boolean), `${view} ${names}`);
    }
  });
  test("描画の途中で、誤りも警告も出さず、外へ通信しない", () =>
    assert.deepEqual([t.errors, t.requests], [[], []]));
});
