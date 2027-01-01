/**
 * @packageDocumentation
 * @responsibility 生成した見本を、操作の名前（読み上げ名）で押し、確認・知らせ・焦点を読む。
 */
import { join } from "node:path";
import { after } from "node:test";
import type { shareBrowser } from "../../../../design-system-builder/tests/support/browser.ts";

/** 操作の名前で押す・答える・書く・読むための、ページの中の処理。 */
export const operations = `window.h=(()=>{
const flat=(e)=>e.innerText.replace(/\\s+/g,' ').trim(),
 name=(e)=>(e.getAttribute('aria-label')??(e.labels?.length?[...e.labels].map(l=>l.textContent).join(' '):e.textContent)).trim(),
 seen=(q,at=document)=>[...at.querySelectorAll(q)].filter(e=>e.checkVisibility()),
 one=(q,n,at)=>{const all=seen(q,at),e=all.find(e=>name(e)===n)??all.find(e=>name(e).startsWith(n));if(!e)throw Error('ない '+n+'／'+all.map(name).join('｜'));return e},
 press=(e)=>{e.focus();e.click()},
 dialog=()=>document.activeElement?.closest('dialog[open]')??[...document.querySelectorAll('dialog[open]')].at(-1),
 field=(n)=>one('input:not([type]),input[type=text],textarea',n);
return {
 press:(n)=>press(one('button',n)),
 answer:(n)=>press(one('button',n,dialog())),
 twice:(n)=>{const e=one('button',n,dialog());e.click();e.click()},
 escape:()=>dialog().dispatchEvent(new Event('cancel',{cancelable:true})),
 leave:()=>document.activeElement?.blur(),
 type:(n,v)=>{const e=field(n),p=e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;e.focus();Object.getOwnPropertyDescriptor(p.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))},
 pick:(n)=>press(seen('button').filter(e=>e.textContent.includes(n)).at(-1)),
 row:(n)=>{const all=seen('button,a,[role=row],[role=treeitem],[role=option]').filter(e=>(e.getAttribute('aria-label')??flat(e)).includes(n)).sort((a,b)=>flat(a).length-flat(b).length);if(!all.length)throw Error('行がない '+n);press(all[0])},
 mark:(n)=>{const e=[...document.querySelectorAll('input[type=radio],input[type=checkbox]')].find(e=>[...e.labels??[]].some(l=>l.checkVisibility()&&flat(l).startsWith(n)));if(!e)throw Error('選択肢がない '+n);press(e)},
 text:()=>flat(document.querySelector('.system')??document.body),
 asked:()=>dialog()?flat(dialog()):'',
 told:()=>seen('[role=status]').map(flat).filter(Boolean),
 focus:()=>document.activeElement===document.body?'（なし）':name(document.activeElement),
 bottom:()=>{const area=[...document.querySelectorAll('[role=status]')].map(e=>e.parentElement),w=innerWidth,h=innerHeight,found=[];
  for(let x=4;x<w;x+=12)for(let y=h-60;y<h;y+=6){const e=document.elementFromPoint(x,y);if(e?.className?.includes?.('application-common')||area.includes(e)&&e.closest('.application-common'))found.push([x,y])}return found.length}
}})()`;
/** 見本を別のタブで開く入口。root は生成物の置き場所。 */
export const operating =
  (browser: ReturnType<typeof shareBrowser>, design: string) =>
  async (
    page: string,
    query: string,
    root = design,
    width = 1440,
    height = 1000,
  ) => {
    const t = await browser.tab(width, height);
    // 済んだ試験のページを残すと、描画のプロセスが試験の数だけ増える。
    after(() => t.close());
    await t.open(join(root, page), query);
    await t.until("document.querySelector('.system button,.system input')");
    await t.run(operations);
    return Object.assign(t, {
      act: async (kind: string, ...args: string[]) => {
        await t.run(`(h.${kind}(${args.map((a) => JSON.stringify(a))}),1)`);
        await t.run(
          "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),60)))",
        );
      },
      asked: () => t.run<string>("h.asked()"),
      tells: async (x: string) =>
        (await t.run<string[]>("h.told()")).some((s) => s.includes(x)),
    });
  };
