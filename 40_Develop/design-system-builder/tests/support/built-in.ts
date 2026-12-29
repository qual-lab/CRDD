/**
 * @packageDocumentation
 * @responsibility 組み込みの描画要素を、一つの部品がすべて使う架空の定義。CRDD の部品・役割の名前は使わない。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary メモリ内
 */
import { minimal, names, partFiles } from "./minimal.ts";

export const loom = "CMP-000911",
  crate = "CMP-000912";
const own = { ui: "UI-000901", namespace: names.ui },
  ink = "solid('Base.Ground.Ink.Color')",
  sheet = "solid('Base.Ground.Sheet.Color')";
/** 5種をすべて使う部品（Loom）と、それを初期値を変えて置く部品（Crate）。 */
export function withLoom(): Record<string, string> {
  return {
    ...minimal(),
    ...partFiles({
      ...own,
      id: loom,
      key: "Loom",
      before:
        "import {attr,bind,call,concat,event,present,raised,solid,style,type Definition} from '@crdd/design'\nimport type {LoomMethods as Methods,LoomScope as Scope} from '@ui/Acme/Loom'\n",
      definition: `{kind:'Components',owner:'Loom',
properties:{label:'text',level:{type:'number',default:0},source:'text',rows:'text[]',
draft:{type:'text',state:true,default:''},lost:{type:'boolean',state:true,default:false},on:{type:'boolean',state:true,default:false},dragged:{type:'text',state:true,default:''},
line:{type:'number[]',get:({styles}:Scope)=>[0,(styles.Graph.Height??0)*styles.Ease.Opacity,40,styles.Graph.Height??0]},
share:{type:'number',get:({level}:Scope)=>level*100}},
events:{onSend:{args:['text'],optional:true}},
methods:{
 reset:{public:true,run({children,setDraft}:Methods){setDraft('');children.Word.focus()}},
 step:{args:['text'],run({children}:Methods,to:string){children.Rows.enter(to)}},
 wrote:{args:['text'],run({setDraft}:Methods,to:string){setDraft(to)}},
 ticked:{args:['boolean'],run({setOn}:Methods,to:boolean){setOn(to)}},
 missed({setLost}:Methods){setLost(true)},
 moved:{args:['text','number','number'],run({setDragged}:Methods,how:string,x:number,y:number){setDragged([how,x,y].join(' '))}},
 send:{args:['text'],run({onSend}:Methods,text:string){onSend?.(text)}}
},
styles:{
 Wide:{extends:{from:'${names.sizer}.${names.core}',reason:'共通の寸法'},tokens:[attr('Background','Fill',${sheet}),attr('Heading','Fill',${ink}),attr('Graph','Height','Value.20px'),attr('Graph','Fill',${ink},{role:'Line'}),attr('Ease','Opacity','Value.0'),attr('Gauge','Fill',${ink},{graphic:true}),attr('Row','Fill',{Default:${ink},Pressed:'@Default'}),attr('Container','PaddingInline','Value.7px')]},
 Slim:{extends:{from:'Wide',reason:'間隔だけが違う'},tokens:[attr('Ease','Opacity','Value.0.75'),attr('Container','PaddingInline','Value.3px')]}
},
composition:{part:'Container',of:'@Region',props:{role:'Section',labelledBy:'Heading'},children:[
 {part:'Heading',of:'@Text',props:{role:'Heading2'},children:[{value:bind('label')}]},
 {part:'Photo',of:'@Image',props:{source:bind('source'),alt:'写真',onFail:event('missed')}},
 {part:'Lost',of:'@Text',when:bind('lost'),children:[{value:'見つからない'}]},
 {part:'Word',of:'@Input',props:{role:'Text',label:'語',value:bind('draft'),onEdit:event('wrote',raised(0)),onCommit:event('send',raised(0))}},
 {part:'Tick',of:'@Input',props:{role:'Checkbox',label:'印',checked:bind('on'),onCheck:event('ticked',raised(0))}},
 {part:'Meter',of:'@Region',props:{role:'ProgressBar',label:'量',value:bind('level'),min:0,max:1},appearance:{Width:{value:80,unit:'px'},Height:{value:4,unit:'px'}},children:[{part:'Gauge',of:'@Region',appearance:{Fill:style('Gauge.Fill'),Height:{value:4,unit:'px'},Width:{value:bind('share'),unit:'%'}}}]},
 {part:'Graph',of:'@Shape',props:{view:[0,0,40,20]},appearance:{Width:{value:40,unit:'px'},Height:style('Graph.Height')},children:[{part:'Stroke',of:'@Shape',props:{role:'Line',points:bind('line')},appearance:{Border:{Width:{value:1,unit:'px'},Fill:style('Graph.Fill')}}}]},
 {part:'Rows',of:'@Region',props:{role:'List',label:'並び'},children:[{part:'Row',of:'@Region',each:{of:bind('rows'),as:'row',key:bind('row')},props:{role:'Button',onPress:event('send',bind('row'))},children:[{value:bind('row')}]}]},
 {part:'Move',of:'@Region',props:{role:'Button',onPress:event('step','First')},children:[{value:'先頭'}]},
 {part:'Move',id:'Back',of:'@Region',props:{role:'Button',onPress:event('step','Last')},children:[{value:'末尾'}]},
 {part:'Grip',of:'@Region',props:{role:'Group',label:'つまみ',describedBy:'Container',onDrag:event('moved',raised(0),raised(1),raised(2))},appearance:{Width:{value:30,unit:'px'},Height:{value:10,unit:'px'}}},
 {part:'Dragged',of:'@Text',when:present('dragged'),children:[{value:concat('動き ',bind('dragged'))}]}
]}}`,
      sample: {
        properties: {
          label: "幅広",
          level: 0.5,
          source: "",
          rows: ["甲", "乙"],
        },
      },
    }),
    ...partFiles({
      ...own,
      id: crate,
      key: "Crate",
      before: "import {attr,bind,type Definition} from '@crdd/design'\n",
      definition: `{kind:'Components',owner:'Crate',properties:{label:'text'},styles:{Primary:{extends:{from:'${names.sizer}.${names.core}',reason:'共通の寸法'},tokens:[attr('Inner.Ease','Opacity','Value.0.25')]}},composition:{part:'Container',of:'@Region',children:[{part:'Inner',of:'Loom.Slim',props:{label:bind('label'),source:'',rows:['戊']}},{part:'Near',of:'@Region',props:{role:'Group',labelledBy:'Inner'},children:[{value:'添え'}]}]}}`,
      sample: { properties: { label: "箱" } },
    }),
  };
}
/** 二つの部品を利用者として置くページ。 */
export const looms = `import {useRef,useState} from 'react'
import {Loom,type LoomHandle} from '@ui/${names.ui}/Loom'
import {Crate} from '@ui/${names.ui}/Crate'
const dot="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='6'/%3E"
export function Page(){const at=useRef<LoomHandle>(null),[sent,set]=useState('');return <>
<div id="wide"><Loom ref={at} label="幅広" level={0.5} source={dot} rows={['甲','乙','丙']} onSend={set}/></div>
<div id="slim"><Loom variant="Slim" label="細身" level={0} source="data:image/png,broken" rows={[]}/></div>
<div id="given"><Loom label="外から" level={1} source={dot} rows={['丁']} appearance={{Ease:{Opacity:0.5},Container:{PaddingInline:0}}}/></div>
<div id="crate"><Crate label="箱"/></div>
<button id="reset" onClick={()=>at.current?.reset()}>戻す</button><output id="sent">{sent}</output></>}
`;
