/**
 * @packageDocumentation
 * @responsibility 公開の処理（Methods）を呼び分ける、架空の部品・UI・画面。CRDD の部品の名前を使わない。Roster は行へ焦点を移せる一覧、Console は Roster を別々の配置・条件付き・繰り返しで置く部品、Hall は画面を ID で置き、離れる前に確認を求める UI、Study はどの UI からも置ける画面。Annex は Hall を含む UI、Kiosk は Study を同時に二つ置く別の製品の UI。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary メモリ内。ファイルへの書込みは writeDefinitions が行う
 */
import { resolve } from "node:path";
import { child, minimal, partFiles, screenDocument } from "./minimal.ts";
export const bazaar = {
  id: "UI-000902",
  namespace: "Bazaar",
  udc: "UDC-000901",
  key: "Placard",
};
export const knob = "UDC-000904",
  roster = "UDC-000902",
  console_ = "UDC-000903",
  hall = "UI-000902",
  study = "SCR-000901",
  lone = "SCR-000902",
  annex = "UI-000903",
  kiosk = "UI-000904";
/** 組み込みの描画だけが使い、公開していない処理。製品の見本からは取り込まない。 */
const web = resolve(import.meta.dirname, "../../src/renderers/web").replaceAll(
  "\\",
  "/",
);
const own = { ui: bazaar.id, namespace: bazaar.namespace },
  face = "attr('Background','Fill',solid('Base.Ground.Sheet.Color'))",
  rows = ["一", "二", "三"],
  shown = (properties: object) => ({ properties }),
  json = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`;
export function withMethods(): Record<string, string> {
  const files = {
    ...minimal(),
    ...child(bazaar),
    ...partFiles({
      ...own,
      id: roster,
      key: "Roster",
      before:
        "import {attr,bind,concat,solid,type Definition} from '@crdd/design'\nimport type {RosterMethods as Methods} from '@ui/Bazaar/Roster'\n",
      definition: `{kind:'Components',owner:'Roster',types:{Way:[1,-1]},
properties:{items:'text[]',label:'text'},
methods:{focus:{public:true,args:['number?'],returns:'boolean',note:'指定行へ焦点を移す。移せなければ false',run({items,children}:Methods,index:number=0){const x=items[index];if(x===undefined)return false;children.Line(x)?.focus();return true}},step:{public:true,args:['Way'],run({children}:Methods,way:1|-1){children.Container.enter(way>0?'Next':'Previous')}}},
styles:{Primary:{tokens:[${face}]}},composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},children:[{part:'Line',of:'@Region',each:{of:bind('items'),as:'item',key:bind('item')},props:{role:'Button'},children:[{value:concat(bind('label'),bind('item'))}]}]}}`,
      sample: shown({ label: "名", items: rows }),
    }),
    ...partFiles({
      ...own,
      id: knob,
      key: "Knob",
      before:
        "import {attr,bind,event,solid,type Definition} from '@crdd/design'\n",
      definition: `{kind:'Components',owner:'Knob',properties:{label:'text'},events:{onPress:{optional:true}},styles:{Primary:{tokens:[${face}]}},composition:{part:'Container',of:'@Region',props:{role:'Button',onPress:event('onPress')},children:[{value:bind('label')}]}}`,
      sample: shown({ label: "押す" }),
    }),
    ...partFiles({
      ...own,
      id: console_,
      key: "Console",
      before:
        "import {attr,bind,call,event,not,present,sequence,solid,type Definition} from '@crdd/design'\nimport type {ConsoleMethods as Methods} from '@ui/Bazaar/Console'\n",
      definition: `{kind:'Components',owner:'Console',
properties:{items:'text[]',groups:'text[]?',open:{type:'boolean',state:true,default:false},said:{type:'text',state:true,default:''}},
events:{onTold:{optional:true,args:['text']}},
methods:{
 second({children,setSaid}:Methods){setSaid(String(children.Second.focus(1)))},
 missing({children,setSaid}:Methods){setSaid(String(children.Second.focus(9)))},
 group:{args:['text'],run({children,setSaid}:Methods,key:string){setSaid(String(children.Each(key)?.focus(2)))}},
 reveal({children,afterUpdate,setOpen,setSaid,onTold}:Methods){setOpen(true);afterUpdate(()=>{setSaid(String(children.Extra?.focus()));onTold?.('開いた')})},
 conceal({setOpen}:Methods){setOpen(false)},
 tell({open,setSaid}:Methods){setSaid(open?'開':'閉')},
 later({tell,afterUpdate,setOpen}:Methods){setOpen(old=>!old);afterUpdate(()=>tell())},
 absent({children,setSaid}:Methods){setSaid(String(children.Extra?.focus()))},
 pick:{args:['text?'],run({setSaid}:Methods,x:string='既定'){setSaid(String(x))}},
 focusFirst:{public:true,returns:'boolean',run({children}:Methods){return children.First.focus()}},
},
styles:{Primary:{tokens:[${face},attr('Said','Fill',solid('Base.Ground.Ink.Color'))]}},
composition:{part:'Container',of:'@Region',children:[
 {part:'First',of:'Roster.Primary',props:{label:'甲',items:bind('items')}},
 {part:'Second',of:'Roster.Primary',props:{label:'乙',items:bind('items')}},
 {part:'Extra',of:'Roster.Primary',when:bind('open'),initialFocus:true,props:{label:'丙',items:bind('items')}},
 {part:'Each',of:'Roster.Primary',when:present('groups'),each:{of:bind('groups'),as:'name',key:bind('name')},props:{label:bind('name'),items:bind('items')}},
 {part:'ToFirst',of:'@Region',props:{role:'Button',onPress:call('First.focus',2)},children:[{value:'甲へ'}]},
 {part:'Next',of:'@Region',props:{role:'Button',onPress:call('First.step',1)},children:[{value:'次'}]},
 {part:'ToSecond',of:'@Region',props:{role:'Button',onPress:event('second')},children:[{value:'乙へ'}]},
 {part:'ToNone',of:'@Region',props:{role:'Button',onPress:event('missing')},children:[{value:'ない行'}]},
 {part:'ToGroup',of:'@Region',props:{role:'Button',onPress:event('group','西')},children:[{value:'西へ'}]},
 {part:'Reveal',of:'@Region',props:{role:'Button',onPress:event('reveal')},children:[{value:'開く'}]},
 {part:'Conceal',of:'@Region',props:{role:'Button',onPress:event('conceal')},children:[{value:'畳む'}]},
 {part:'Later',of:'@Region',props:{role:'Button',onPress:event('later')},children:[{value:'後で'}]},
 {part:'Absent',of:'@Region',props:{role:'Button',onPress:event('absent')},children:[{value:'不在'}]},
 {part:'Pick',of:'@Region',props:{role:'Button',onPress:event('pick',undefined)},children:[{value:'領域から選ぶ'}]},
 {part:'PickBoth',of:'@Region',props:{role:'Button',onPress:sequence(event('conceal'),event('pick',undefined))},children:[{value:'続けて選ぶ'}]},
 {part:'Picker',of:'Knob.Primary',props:{label:'部品から選ぶ',onPress:event('pick')}},
 {part:'Said',of:'@Text',children:[{value:bind('said')}]},
]},contrast:[{front:'Said',back:'Background'}]}`,
      sample: shown({ items: rows, groups: ["東", "西"] }),
    }),
    [`${hall}/definition.ts`]: `import {bind,equals,event,type UIDefinition} from '@crdd/design'
import type {HallMethods as Methods,HallScope as Scope} from '@ui/Bazaar/ui'
export default {id:'UI-000902',namespace:'Bazaar',inherits:'UI-000901',name:'Hall',
interfaces:{Parting:{methods:{unsaved:{returns:'boolean'},ask:{}},events:{decide:{args:['boolean']}}}},
surface:{brand:'nova',theme:'dusk',narrow:bind('small')},
types:{Room:{id:'text',name:'text'}},
properties:{current:'text',rooms:'Room[]',dirty:'boolean',items:'text[]',small:{type:'boolean',condition:'Narrow'},
 going:{type:'text',state:true,default:''},
 room:{type:'Room',get:({rooms,current}:Scope)=>rooms.find(x=>x.id===current)??{id:'',name:''}}},
events:{enter:{args:['text']}},
methods:{
 leave:{args:['text'],run({children,setGoing,enter}:Methods,to:string){
  if(!children.Study?.unsaved()){enter(to);return}
  setGoing(to);children.Study.ask()
 }},
 decide:{args:['boolean'],run({going,setGoing,enter}:Methods,go:boolean){if(!going)return;setGoing('');if(go)enter(going)}},
},
composition:{group:[
 {part:'Door',of:'Knob.Primary',each:{of:bind('rooms'),as:'door',key:bind('door.id')},props:{label:bind('door.name'),onPress:event('leave',bind('door.id'))}},
 {part:'Study',of:'SCR-000901',when:equals('current','a'),supports:['Parting'],props:{dirty:bind('dirty'),items:bind('items'),room:bind('room'),decide:event('decide')}},
]}} satisfies UIDefinition
`,
    [`${study}/screen_definition.md`]: screenDocument(study, hall, "書斎"),
    [`${study}/definition.ts`]: `import {bind,event,type ScreenDefinition} from '@crdd/design'
import type {StudyMethods as Methods} from '@ui/Bazaar/screens/SCR-000901'
export default {id:'SCR-000901',name:'Study',types:{Place:{name:'text'}},
properties:{dirty:'boolean',items:'text[]',room:'Place',asking:{type:'boolean',state:true,default:false}},
events:{decide:{args:['boolean']}},
methods:{
 unsaved:{public:true,returns:'boolean',run:({dirty}:Methods)=>dirty},
 ask:{public:true,run({setAsking}:Methods){setAsking(true)}},
 answer:{args:['boolean'],run({setAsking,decide}:Methods,go:boolean){setAsking(false);decide(go)}},
},
composition:{group:[
 {part:'Where',of:'Knob.Primary',props:{label:bind('room.name')}},
 {part:'Rows',of:'Roster.Primary',props:{label:'書',items:bind('items')}},
 {group:[
  {part:'Go',of:'Knob.Primary',props:{label:'破棄して移る',onPress:event('answer',true)}},
  {part:'Stay',of:'Knob.Primary',props:{label:'とどまる',onPress:event('answer',false)}}],when:bind('asking')},
]}} satisfies ScreenDefinition
`,
    [`${lone}/screen_definition.md`]: screenDocument(lone, hall, "控え"),
    [`${lone}/definition.ts`]: `import {bind,type ScreenDefinition} from '@crdd/design'
export default {id:'SCR-000902',name:'Lone',properties:{note:'text'},composition:{part:'Note',of:'Knob.Primary',props:{label:bind('note')}}} satisfies ScreenDefinition
`,
    [`${lone}/Samples/sample.json`]: json(shown({ note: "控え" })),
    [`${study}/Samples/sample.json`]: json(
      shown({ dirty: false, items: ["一", "二"], room: { name: "単体" } }),
    ),
    [`${hall}/Samples/sample.json`]: json({
      ...shown({
        current: "a",
        rooms: [
          { id: "a", name: "東の間" },
          { id: "b", name: "西の間" },
        ],
        dirty: true,
        items: ["一", "二"],
      }),
      options: { 部屋: { 東: { current: "a" }, 西: { current: "b" } } },
      events: { enter: [{ set: { current: { $: "raised", at: 0 } } }] },
    }),
  };
  return files;
}
/** 継承の外の UI を ID で置く UI と、別の製品の画面を同時に二つ置く UI。どちらも、共通の UI だけを受け継ぐ。 */
export function withNested(): Record<string, string> {
  return {
    ...withMethods(),
    [`${annex}/ui_definition.md`]: `# ${annex} Annex\n`,
    [`${annex}/definition.ts`]: `import {bind,event,present,type UIDefinition} from '@crdd/design'
export default {id:'UI-000903',namespace:'Annex',inherits:'UI-000901',name:'Annex',types:{Room:{id:'text',name:'text'}},
properties:{current:'text',rooms:'Room[]',open:'boolean',memo:'text?'},events:{enter:{args:['text']}},
composition:{group:[{part:'Spare',of:'SCR-000902',when:present('memo'),props:{note:bind('memo')}},{part:'Hall',of:'UI-000902',when:bind('open'),props:{current:bind('current'),rooms:bind('rooms'),dirty:false,items:['一'],enter:event('enter')}}]}} satisfies UIDefinition
`,
    // 開いた後の部屋は選択肢で選ぶ。対象の画面がない部屋（b）も選べる。
    [`${annex}/Samples/sample.json`]: json({
      ...shown({
        open: false,
        current: "a",
        rooms: [{ id: "a", name: "離れ" }],
      }),
      starts: { "Hall.Study": { open: true } },
      options: { 部屋: { a: { current: "a" }, b: { current: "b" } } },
      view: { address: { 部屋: "data" } },
    }),
    [`${kiosk}/ui_definition.md`]: `# ${kiosk} Kiosk\n`,
    [`${kiosk}/definition.ts`]: `import {bind,event,raised,type UIDefinition} from '@crdd/design'
import type {KioskMethods as Methods} from '@ui/Kiosk/ui'
export default {id:'UI-000904',namespace:'Kiosk',inherits:'UI-000901',name:'Kiosk',
surface:{brand:'nova',theme:'dusk',narrow:false},
properties:{pair:'boolean',said:{type:'text',state:true,default:'未'}},
methods:{told:{args:['text','boolean'],run({setSaid}:Methods,who:string,go:boolean){setSaid(who+(go?'続':'止'))}},
 askLeft:{public:true,run({children}:Methods){children.Left?.ask()}},
 askRight:{public:true,run({children}:Methods){children.Right.ask()}}},
composition:{group:[
 {part:'Left',of:'SCR-000901',when:bind('pair'),props:{dirty:true,items:['左一','左二'],room:{name:bind('said')},decide:event('told','左',raised(0))}},
 {part:'Right',of:'SCR-000901',props:{dirty:true,items:['右一','右二'],room:{name:bind('said')},decide:event('told','右',raised(0))}},
]}} satisfies UIDefinition
`,
    [`${kiosk}/Samples/sample.json`]: json(shown({ pair: true })),
  };
}
/** 部品・UI を利用者として置き、公開の処理と実行時の補助を操作するページ。見本とは別に、試験だけが束ねる。 */
export const bench = `import {Fragment,useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {useAfterUpdate,useKept} from '@crdd/design/web'
import {useBackToClose} from '${web}/back.ts'
import {useDescription,useExpanded,useTarget} from '${web}/target.ts'
import {Hall} from '@ui/Bazaar/ui'
import {Console} from '@ui/Bazaar/Console'
const items=['一','二']
const moves:string[]=[],told:string[]=[];Object.assign(window,{moves,told})
/** 戻る操作で閉じる表示。history を見て、置かれた印と、ほかの処理の状態を確かめる。 */
function Layer({name}:{name:string}){
 const [open,setOpen]=useState(false),[row,setRow]=useState(0)
 const close=useBackToClose({open,enabled:true,onClose:()=>setOpen(false),onReopen:()=>setOpen(true)})
 return <p id={name} data-open={open} data-row={row}><button type="button" className="open" onClick={()=>setOpen(true)}>開く</button><button type="button" className="close" onClick={close}>閉じる</button><button type="button" className="pick" onClick={()=>{setRow(row+1);setOpen(false)}}>選ぶ</button></p>
}
/** 子の表示の直後の処理から、親の処理を呼ぶ。予約した処理は、同時に求めた変更の表示より先に働かない。 */
function Child({ready,act}:{ready:boolean;act:()=>void}){useEffect(()=>{if(ready)act()},[ready]);return null}
function Order(){
 const [ready,setReady]=useState(false),[value,setValue]=useState('前'),[seen,setSeen]=useState(''),after=useAfterUpdate()
 return <p id="order" data-seen={seen}><button type="button" onClick={()=>setReady(true)}>順序</button><b>{value}</b><Child ready={ready} act={()=>{setValue('後');after(()=>setSeen(document.querySelector('#order b')!.textContent!))}}/></p>
}
/** 対象が替わると戻る状態。同じ更新で入れた値は、替わった後の対象へ持ち込まない。 */
function Kept(){
 const [target,setTarget]=useState(1),[value,setValue]=useKept(()=>'初期'+target,[target])
 return <p id="kept" data-value={value}><button type="button" onClick={()=>setValue('入力')}>入れる</button><button type="button" onClick={()=>{setTarget(target+1);setValue('古い')}}>替える</button></p>
}
/** 中身の実要素へ、説明と開閉を結び付ける。包む要素を足さず、中身が替わると新しい対象へ移る。 */
function Mark({name,on=true,open,children}:{name:string;on?:boolean;open?:boolean;children:ReactNode}){
 const [ref,target]=useTarget(),id=useId()
 useDescription(target,on?id:undefined);useExpanded(open===undefined?null:target,!!open,id)
 return <><Fragment ref={ref}>{children}</Fragment><i id={id} data-mark={name}/></>
}
function Marks(){
 const [on,setOn]=useState(true),[shape,setShape]=useState(0),[note,setNote]=useState('own'),own=useRef<HTMLButtonElement>(null)
 return <p id="marks"><button type="button" onClick={()=>setOn(!on)}>説明</button><button type="button" onClick={()=>setShape((shape+1)%4)}>中身</button><button type="button" onClick={()=>setNote(note+'2')}>書き直す</button><button type="button" onClick={()=>own.current?.focus()}>焦点</button>
  <Mark name="outer" open={!on}><Mark name="inner" on={on}>{shape===0?<button type="button" className="aim" ref={own} aria-describedby={note}>対象</button>:shape===1?<span className="wrap"><button type="button" className="aim" ref={own}>内側</button></span>:shape===2?<em className="aim">文</em>:null}</Mark></Mark></p>
}
export function Page(){
 const [dirty,setDirty]=useState(true),[on,setOn]=useState(true),[layer,setLayer]=useState(true)
 return <>
  <button type="button" id="clean" onClick={()=>setDirty(x=>!x)}>未保存</button>
  <Hall current="a" rooms={[{id:'a',name:'東の間'},{id:'b',name:'西の間'}]} enter={id=>{moves.push(id)}} dirty={dirty} items={items}/>
  <button type="button" id="layer" onClick={()=>setLayer(x=>!x)}>重なり</button>
  {layer&&<Layer name="one"/>}<Layer name="two"/>
  <Order/><Kept/><Marks/>
  <div id="left" onClick={e=>{if(e.shiftKey)setOn(false)}}>{on&&<Console onTold={x=>{told.push(x)}} items={['一','二','三']} groups={['東','西']}/>}</div>
  <div id="right"><Console items={['一','二','三']}/></div>
 </>
}
`;
/** 同じ画面を二つ置く UI の、公開の処理を呼ぶページ。 */
export const twin = `import {useRef,useState} from 'react'
import {Kiosk,type KioskHandle} from '@ui/Kiosk/ui'
export function Page(){
 const ref=useRef<KioskHandle>(null),[pair,setPair]=useState(true)
 return <><p id="act"><button type="button" onClick={()=>ref.current?.askLeft()}>左へ</button><button type="button" onClick={()=>ref.current?.askRight()}>右へ</button><button type="button" onClick={()=>setPair(x=>!x)}>左を外す</button></p><Kiosk ref={ref} pair={pair}/></>
}
`;
