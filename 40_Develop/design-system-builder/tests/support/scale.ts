/**
 * @packageDocumentation
 * @responsibility 画面の数だけを変えられる、架空の製品。画面が増えると、共通の枠の登録・遷移・状態の条件も増える。画面は、切り替える本文・一つずつ見せる段・確認を持ち、書きかけを枠へ知らせ、次の画面へ移る。
 * @trace ERB-ST-049
 * @level ST
 * @scope 拡張性の試験と測定の準備
 * @boundary メモリ内。ファイルへの書込みは writeDefinitions が行う
 */
import { harbor, options, quay, withFlow } from "./flow.ts";
import { screenDocument } from "./minimal.ts";
/** 何番目かの画面の ID。 */
export const scaled = (i: number): string =>
  `SCR-${String(920_000 + i).padStart(6, "0")}`;
export function withScreens(count: number): Record<string, string> {
  const files = Object.fromEntries(
      Object.entries(withFlow()).filter(([at]) => !at.startsWith(options)),
    ),
    base = files[`${harbor}/definition.ts`] ?? "",
    all = Array.from({ length: count }, (_, i) => i);
  for (const at of Object.keys(files))
    if (at.startsWith(`${harbor}/`)) delete files[at];
  for (const i of all) {
    const id = scaled(i);
    files[`${id}/screen_definition.md`] =
      `${screenDocument(id, quay, `港${i}`)}\n<a id="k002"></a>\n### K002 捨てる前\n\n確かめる。\n`;
    files[`${id}/Samples/sample.json`] = '{\n "properties": {}\n}\n';
    files[`${id}/definition.ts`] = base
      .replaceAll(harbor, id)
      .replaceAll("HarborMethods", `Harbor${i}Methods`)
      .replace("name:'Harbor'", `name:'Harbor${i}'`)
      .replace(
        " messages:{",
        " events:{onNext:{args:['text']},onDirty:{args:['boolean']}},\n messages:{",
      )
      .replace(
        "write({setText}:Methods){setText('書いた')}",
        "write({setText,onDirty}:Methods){setText('書いた');onDirty(true)}",
      )
      .replace(
        " composition:{group:[",
        ` composition:{group:[\n  {part:'Next',of:'Knob.Primary',props:{onTap:event('onNext','s${(i + 1) % count}')},children:[{value:'次へ'}]},`,
      );
  }
  files[`${quay}/definition.ts`] =
    `import {bind,equals,event,messages,raised,str,type UIDefinition} from '@crdd/design'
import type {QuayViewMethods as Methods,MessageAnswer} from '@ui/Quay/ui'
let made=0
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 properties:{
  place:{type:'text',state:true,default:'s0'},wanted:{type:'text',state:true,default:'s0'},
  dirty:{type:'boolean',state:true,default:false},request:{type:'Message?',state:true}
 },
 methods:{
  go:{args:['text'],run({dirty,setPlace,setWanted,setRequest}:Methods,to:string){if(dirty){setWanted(to);setRequest({id:'n'+(++made),kind:'Quay.Part'});return}setPlace(to)}},
  mark:{args:['boolean'],run({setDirty}:Methods,to:boolean){setDirty(to)}},
  reply:{args:['MessageAnswer'],run({request,wanted,setRequest,setDirty,setPlace}:Methods,to:MessageAnswer){if(!request||request.id!==to.id)return;setRequest(undefined);if(to.answer==='yes'){setDirty(false);setPlace(wanted)}}}
 },
 messages:{Part:{key:'K001',events:{yes:{note:'離れる'},no:{note:'残る'}},priority:'High',
  composition:{part:'Ask',of:'Hatch.Primary',props:{title:str('Quay.Harbor.Drop'),onShut:event('no')},children:[{part:'Yes',of:'Knob.Primary',props:{onTap:event('yes')},children:[{value:'離れる'}]},{part:'No',of:'Knob.Primary',props:{onTap:event('no')},children:[{value:'残る'}]}]}}},
 composition:{group:[
  {part:'Places',of:'Rail.Primary',props:{stops:[${all.map((i) => `{id:'s${i}',label:'港${i}'}`).join(",")}],value:bind('place'),deck:'Main',onPick:event('go',raised(0))}},
${all.map((i) => `  {part:'Harbor${i}',of:'${scaled(i)}',when:equals('place','s${i}'),props:{onNext:event('go',raised(0)),onDirty:event('mark',raised(0))}}`).join(",\n")},
  messages('request',event('reply',raised(0)))
 ]}
} satisfies UIDefinition
`;
  return files;
}
