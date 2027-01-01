/**
 * @packageDocumentation
 * @responsibility 広い図を持つ架空の部品。選べる札、動かせる札、写せる文字、入力欄、札の中の独立した操作を、一つの図の上に置く。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary メモリ内
 */
import { minimal, names, partFiles } from "./minimal.ts";

/** 選べる札の幅・高さと、並びの間隔。 */
export const spot = { across: 8, stepX: 200, stepY: 110 } as const;
export const withExpanse = (): Record<string, string> => ({
  ...minimal(),
  ...partFiles({
    ui: "UI-000901",
    namespace: names.ui,
    id: "CMP-000913",
    key: "Expanse",
    before:
      "import {attr,bind,event,raised,solid,type Definition} from '@crdd/design'\nimport type {ExpanseMethods as Methods,ExpanseScope as Scope} from '@ui/Acme/Expanse'\n",
    definition: `{kind:'Components',owner:'Expanse',
types:{Spot:{id:'text',x:'number',y:'number'}},
properties:{count:'number',log:{type:'text[]',state:true,default:[]},seen:{type:'text',state:true,default:''},draft:{type:'text',state:true,default:''},
tall:{type:'number',get:({count}:Scope)=>Math.ceil(count/${spot.across})*${spot.stepY}+${spot.stepY}},
spots:{type:'Spot[]',get:({count}:Scope)=>Array.from({length:count},(_,i)=>({id:'札'+i,x:i%${spot.across}*${spot.stepX}+10,y:Math.floor(i/${spot.across})*${spot.stepY}+${spot.stepY}}))}},
methods:{
 note:{args:['text'],run({setLog}:Methods,what:string){setLog(was=>[...was,what])}},
 look:{args:['number','number','number','boolean'],run({setSeen}:Methods,x:number,y:number,scale:number,fit:boolean){setSeen([Math.round(x),Math.round(y),scale.toFixed(2),fit].join(' '))}},
 carry:{args:['text'],run({setLog}:Methods,how:string){if(how!=='Move')setLog(was=>[...was,'運ぶ'+how])}},
 wrote:{args:['text'],run({setDraft}:Methods,to:string){setDraft(to)}}
},
styles:{Primary:{extends:{from:'${names.sizer}.${names.core}',reason:'共通の寸法'},tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color'))]}},
composition:{part:'Container',of:'@Region',appearance:{Height:{value:400,unit:'px'}},children:[
 {part:'Plane',of:'@Region',props:{role:'Canvas',label:'図',contentWidth:${spot.across * spot.stepX},contentHeight:bind('tall'),zoomMin:25,zoomMax:200,start:[0,0,1,0],onView:event('look')},children:[
  {part:'Spot',of:'@Region',each:{of:bind('spots'),as:'spot',key:bind('spot.id')},props:{role:'Button',onPress:event('note',bind('spot.id'))},appearance:{Position:'Absolute',X:{value:bind('spot.x'),unit:'px'},Y:{value:bind('spot.y'),unit:'px'},Width:{value:170,unit:'px'},Height:{value:80,unit:'px'}},children:[
   {part:'Name',of:'@Text',children:[{value:bind('spot.id')}]},{part:'State',of:'@Text',children:[{value:'進行中'}]}]},
  {part:'Carried',of:'@Region',props:{role:'Group',label:'動かす札',onDrag:event('carry',raised(0))},appearance:{Position:'Absolute',X:{value:10,unit:'px'},Y:{value:10,unit:'px'},Width:{value:80,unit:'px'},Height:{value:40,unit:'px'}},children:[{value:'動かす'}]},
  {part:'Copied',of:'@Text',props:{selectable:true},appearance:{Position:'Absolute',X:{value:110,unit:'px'},Y:{value:10,unit:'px'}},children:[{value:'写せる文字の並び'}]},
  {part:'Word',of:'@Input',props:{role:'Text',label:'語',value:bind('draft'),onEdit:event('wrote',raised(0))},appearance:{Position:'Absolute',X:{value:280,unit:'px'},Y:{value:10,unit:'px'}}}
 ]},
 {part:'Log',of:'@Text',children:[{value:bind('seen')}]},
 {part:'Done',of:'@Region',props:{role:'List',label:'記録'},children:[{part:'Line',of:'@Text',each:{of:bind('log'),as:'line',key:bind('line')},children:[{value:bind('line')}]}]}
]}}`,
    sample: { properties: { count: 8 } },
  }),
});
/** 図の上下に、ふつうの文と、ページの送りを持たせたページ。 */
export const expanse = (
  count: number,
): string => `import {Expanse} from '@ui/${names.ui}/Expanse'
export function Page(){return <div style={{width:800}}><p id="above">図の外の文</p><Expanse count={${count}}/><div style={{height:2000}}>続き</div></div>}
`;
