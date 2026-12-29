/**
 * @packageDocumentation
 * @responsibility 画面遷移の抽出を確かめる、架空の製品。CRDD の部品の名前・K 番号の付け方・画面の構成に寄せず、部品の名前だけを引数で替えられる。Harbor は、切り替える本文・一つずつ見せる段・確認を持つ画面、Options は、名前を渡して節へ送れる画面、UI は両方を置いて移る。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary メモリ内。ファイルへの書込みは writeDefinitions が行う
 */
import { minimal, partFiles, screenDocument } from "./minimal.ts";
export const quay = "UI-000911",
  harbor = "SCR-000911",
  options = "SCR-000912";
/** 部品の名前。遷移の結果は、名前によらない。 */
export type Tools = {
  knob: string;
  rail: string;
  deck: string;
  twin: string;
  hatch: string;
  shelf: string;
};
export const tools: Tools = {
  knob: "Knob",
  rail: "Rail",
  deck: "Deck",
  twin: "Twin",
  hatch: "Hatch",
  shelf: "Shelf",
};
const face = "attr('Background','Fill',solid('Base.Ground.Sheet.Color'))",
  json = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`;
const word = (draft: string) => ({ draft, description: draft });
export function withFlow(t: Tools = tools): Record<string, string> {
  const own = { ui: quay, namespace: "Quay" },
    part = (
      id: string,
      key: string,
      body: string,
      sample: object,
      types = "",
    ) =>
      partFiles({
        ...own,
        id,
        key,
        before:
          "import {all,attr,bind,choose,equals,event,raised,solid,type Definition} from '@crdd/design'\n" +
          types,
        definition: `{kind:'Components',owner:'${key}',${body},styles:{Primary:{tokens:[${face}]}}}`,
        sample: { properties: sample },
      }),
    tap = (id: string, text: string, to: string, more = "") =>
      `{part:'${id}',of:'${t.knob}.Primary',props:{onTap:${to}},children:[{value:'${text}'}]${more}}`;
  return {
    ...minimal(),
    [`${quay}/definition.ts`]: `import {bind,equals,event,type UIDefinition} from '@crdd/design'
import type {QuayViewMethods as Methods} from '@ui/Quay/ui'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 properties:{place:{type:'text',state:true,default:'harbor'}},
 events:{depart:{args:['text']}},
 methods:{
  go:{args:['text'],run({setPlace}:Methods,to:string){setPlace(to)}},
  tune({setPlace,afterUpdate,children}:Methods){setPlace('options');afterUpdate(()=>children.Options?.visit('sound'))}
 },
 composition:{group:[
  ${tap("ToHarbor", "港", "event('go','harbor')")},
  ${tap("ToOptions", "設定", "event('go','options')")},
  ${tap("Tune", "音", "event('tune')")},
  ${tap("Leave", "外へ", "event('depart','elsewhere')")},
  {part:'Harbor',of:'${harbor}',when:equals('place','harbor')},
  {part:'Options',of:'${options}',when:equals('place','options')}
 ]}
} satisfies UIDefinition
`,
    [`${quay}/ui_definition.md`]: `# ${quay} Quay\n`,
    [`${quay}/Strings/strings.json`]: json({
      "Harbor.Drop": word("捨てますか"),
      "Harbor.Done": word("終わりました"),
    }),
    ...part(
      "UDC-000911",
      t.knob,
      "properties:{children:'slot?'},events:{onTap:{}},composition:{part:'Container',of:'@Region',props:{role:'Button',onPress:event('onTap')},children:[{value:bind('children')}]}",
      { children: "押す" },
    ),
    ...part(
      "UDC-000912",
      t.rail,
      "types:{Stop:{id:'text',label:'text'}},properties:{stops:'Stop[]',value:'text',deck:'text'},events:{onPick:{args:['text']}},composition:{part:'Container',of:'@Region',props:{role:'TabList',label:'並び'},children:[{part:'Stop',of:'@Region',each:{of:bind('stops'),as:'stop',key:bind('stop.id')},props:{role:'Tab',panel:bind('deck'),item:bind('stop.id'),selected:equals('value',bind('stop.id')),onPress:event('onPick',bind('stop.id'))},children:[{value:bind('stop.label')}]}]}",
      { stops: [{ id: "a", label: "甲" }], value: "a", deck: "Demo" },
    ),
    ...part(
      "UDC-000913",
      t.deck,
      "properties:{name:'text',value:'text',children:'slot?'},composition:{part:'Container',of:'@Region',props:{role:'TabPanel',panel:bind('name'),item:bind('value')},children:[{value:bind('children')}]}",
      { name: "Demo", value: "a", children: "本文" },
    ),
    ...part(
      "UDC-000914",
      t.twin,
      "properties:{near:'slot',far:'slot',at:'text'},events:{onReturn:{}},composition:{part:'Container',of:'@Region',children:[{part:'Near',of:'@Region',appearance:{Visibility:choose(equals('at','near'),'Visible','Collapsed')},children:[{value:bind('near')}]},{part:'Far',of:'@Region',appearance:{Visibility:choose(equals('at','far'),'Visible','Collapsed')},children:[{part:'Return',of:'@Region',props:{role:'Button',onPress:event('onReturn')},children:[{value:'戻る'}]},{value:bind('far')}]}]}",
      { near: "手前", far: "奥", at: "near" },
    ),
    ...part(
      "UDC-000915",
      t.hatch,
      "properties:{title:'text',children:'slot?'},events:{onShut:{}},composition:{part:'Container',of:'@Region',props:{role:'Dialog',label:bind('title'),open:true,onDismiss:event('onShut')},children:[{value:bind('title')},{value:bind('children')}]}",
      { title: "確かめる", children: "本文" },
    ),
    ...part(
      "UDC-000916",
      t.shelf,
      `types:{Row:{id:'text',name:'text'}},properties:{rows:'Row[]'},methods:{visit:{public:true,args:['text'],run({children}:Methods,id:string){children.Line(id)?.reveal();children.Line(id)?.focus()}}},composition:{part:'Container',of:'@Region',children:[{part:'Line',of:'@Region',each:{of:bind('rows'),as:'row',key:bind('row.id')},props:{role:'Heading3',tabStop:false},children:[{value:bind('row.name')}]}]}`,
      { rows: [{ id: "a", name: "甲" }] },
      `import type {${t.shelf}Methods as Methods} from '@ui/Quay/${t.shelf}'\n`,
    ),
    [`${harbor}/screen_definition.md`]: `${screenDocument(harbor, quay, "港")}\n<a id="k002"></a>\n### K002 捨てる前\n\n確かめる。\n`,
    [`${harbor}/definition.ts`]: `import {bind,equals,event,messages,nodes,raised,str,type ScreenDefinition} from '@crdd/design'
import type {HarborMethods as Methods,MessageAnswer,Message} from '@ui/Quay/screens/${harbor}'
let made=0
export default {id:'${harbor}',name:'Harbor',
 properties:{
  page:{type:'text',state:true,default:'map'},step:{type:'text',state:true,default:'near'},
  request:{type:'Message?',state:true},text:{type:'text',state:true,default:''}
 },
 methods:{
  turn:{args:['text'],run({setPage}:Methods,to:string){setPage(to)}},
  move:{args:['text'],run({setStep}:Methods,to:string){setStep(to)}},
  write({setText}:Methods){setText('書いた')},
  drop({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})},
  reply:{args:['MessageAnswer'],run({request,setRequest,setText,setStep}:Methods,to:MessageAnswer){if(!request||request.id!==to.id)return;setRequest(undefined);if(to.answer==='yes'){setText('');setStep('near')}}}
 },
 messages:{Drop:{key:'K002',events:{yes:{note:'捨てる'},no:{note:'残す'}},priority:'High',
  composition:{part:'Ask',of:'${t.hatch}.Primary',props:{title:str('Quay.Harbor.Drop'),onShut:event('no')},children:[${tap("Yes", "捨てる", "event('yes')")},${tap("No", "残す", "event('no')")}]}}},
 composition:{group:[
  {part:'Turn',of:'${t.rail}.Primary',props:{stops:[{id:'map',label:'地図'},{id:'log',label:'日誌'}],value:bind('page'),deck:'Main',onPick:event('turn',raised(0))}},
  {part:'Body',of:'${t.deck}.Primary',props:{name:'Main',value:bind('page')},children:[
   {part:'Pair',of:'${t.twin}.Primary',when:equals('page','map'),props:{at:bind('step'),onReturn:event('move','near'),
    near:nodes({value:'一覧の場所'},${tap("Enter", "奥へ", "event('move','far')")}),
    far:nodes({value:'詳しい場所'},${tap("Out", "手前へ", "event('move','near')")},${tap("Write", "書く", "event('write')")},${tap("Drop", "捨てる", "event('drop')")})
   }},
   {part:'Short',of:'${t.knob}.Primary',when:equals('page','log'),props:{onTap:event('turn','map')},children:[{value:'地図で見る'}]}
  ]},
  messages('request',event('reply',raised(0)))
 ]}
} satisfies ScreenDefinition
`,
    [`${harbor}/Samples/sample.json`]: json({ properties: {} }),
    [`${options}/screen_definition.md`]: screenDocument(options, quay, "設定"),
    [`${options}/definition.ts`]: `import {type ScreenDefinition} from '@crdd/design'
import type {OptionsMethods as Methods} from '@ui/Quay/screens/${options}'
export default {id:'${options}',name:'Options',
 methods:{visit:{public:true,args:['text'],run({children}:Methods,id:string){children.Rows.visit(id)}}},
 composition:{group:[{part:'Rows',of:'${t.shelf}.Primary',props:{rows:[{id:'look',name:'見た目'},{id:'sound',name:'音'}]}}]}
} satisfies ScreenDefinition
`,
    [`${options}/Samples/sample.json`]: json({ properties: {} }),
  };
}
