/**
 * @packageDocumentation
 * @responsibility 画面の数だけを変えられる、架空の製品。画面が増えると、共通の枠の登録・遷移・状態の条件も増える。画面は、切り替える本文・一つずつ見せる段・確認と、離れる前の確認を持ち、次の画面へ移る。
 * @trace ERB-ST-049
 * @level ST
 * @scope 拡張性の試験と測定の準備
 * @boundary メモリ内。ファイルへの書込みは writeDefinitions が行う
 */
import { harbor, options, quay, withFlow } from "./flow.ts";
import { screenDocument } from "./minimal.ts";
import { change } from "./strings.ts";
/** 何番目かの画面の ID。 */
export const scaled = (i: number): string =>
  `SCR-${String(920_000 + i).padStart(6, "0")}`;
/** 確認の番号と答えを手で扱う書き方を、宣言へ替える。 */
export const declared = (text: string): string =>
  change({ at: text }, [
    ["at", ",MessageAnswer,Message}", "}"],
    ["at", "let made=0\n", ""],
    ["at", "\n  request:{type:'Message?',state:true},", "\n  "],
    [
      "at",
      "drop({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})}",
      "drop({ask}:Methods){ask('Drop')}",
    ],
    [
      "at",
      ",\n  reply:{args:['MessageAnswer'],run({request,setRequest,setText,setStep}:Methods,to:MessageAnswer){if(!request||request.id!==to.id)return;setRequest(undefined);if(to.answer==='yes'){setText('');setStep('near')}}}",
      "",
    ],
    [
      "at",
      "{key:'K002',events:{yes:",
      "{key:'K002',confirm:({setText,setStep}:Methods)=>{setText('');setStep('near')},events:{confirm:",
    ],
    ["at", "props:{onTap:event('yes')}", "props:{onTap:event('confirm')}"],
    ["at", "messages('request',event('reply',raised(0)))", "messages()"],
  ]).at ?? "";
export function withScreens(count: number): Record<string, string> {
  const files = Object.fromEntries(
      Object.entries(withFlow()).filter(([at]) => !at.startsWith(options)),
    ),
    base = declared(files[`${harbor}/definition.ts`] ?? ""),
    all = Array.from({ length: count }, (_, i) => i);
  for (const at of Object.keys(files))
    if (at.startsWith(`${harbor}/`)) delete files[at];
  for (const i of all) {
    const id = scaled(i);
    files[`${id}/screen_definition.md`] =
      `${screenDocument(id, quay, `港${i}`)}\n<a id="k002"></a>\n### K002 捨てる前\n\n確かめる。\n<a id="k003"></a>\n### K003 離れる前\n\n確かめる。\n`;
    files[`${id}/Samples/sample.json`] = '{\n "properties": {}\n}\n';
    files[`${id}/definition.ts`] = base
      .replaceAll(harbor, id)
      .replaceAll("HarborMethods", `Harbor${i}Methods`)
      .replace("name:'Harbor'", `name:'Harbor${i}'`)
      .replace(
        " messages:{",
        " events:{onNext:{args:['text']}},\n guards:{Parting:{when:({text}:Methods)=>!!text,ask:'Part'}},\n messages:{Part:{key:'K003',args:{purpose:'text'},events:{confirm:{note:'離れる'},no:{note:'残る'}},priority:'High',composition:{part:'Ask',of:'Hatch.Primary',props:{title:str('Quay.Harbor.Drop'),onShut:event('no')},children:[{part:'Yes',of:'Knob.Primary',props:{onTap:event('confirm')},children:[{value:'離れる'}]},{part:'No',of:'Knob.Primary',props:{onTap:event('no')},children:[{value:'残る'}]}]}},",
      )
      .replace(
        " composition:{group:[",
        ` composition:{group:[\n  {part:'Next',of:'Knob.Primary',props:{onTap:event('onNext','s${(i + 1) % count}')},children:[{value:'次へ'}]},`,
      );
  }
  files[`${quay}/definition.ts`] =
    `import {bind,equals,event,raised,type UIDefinition} from '@crdd/design'
import type {QuayViewMethods as Methods} from '@ui/Quay/ui'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 interfaces:{Parting:{guard:{purpose:'text'}}},
 properties:{place:{type:'text',state:true,default:'s0'}},
 methods:{
  go:{args:['text'],through:{guard:'Parting',purpose:(to:string)=>to},run({setPlace}:Methods,to:string){setPlace(to)}}
 },
 composition:{group:[
  {part:'Places',of:'Rail.Primary',props:{stops:[${all.map((i) => `{id:'s${i}',label:'港${i}'}`).join(",")}],value:bind('place'),deck:'Main',onPick:event('go',raised(0))}},
${all.map((i) => `  {part:'Harbor${i}',of:'${scaled(i)}',when:equals('place','s${i}'),supports:['Parting'],props:{onNext:event('go',raised(0))}}`).join(",\n")}
 ]}
} satisfies UIDefinition
`;
  return files;
}
