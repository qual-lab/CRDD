import type {BoardMethods as Methods,BoardScope as Scope} from '@ui/Standard/Board'
import {any,attr,bind,choose,type Definition,event,present,raised,str,style} from '@crdd/design'
export default {
 // 列の並びと横の送りを持つ。列の幅は見える列の数で等分し、列ごとに中身を縦に送る。ドラッグは持たない。
 // 列の名前・順序・カードの内容は利用側が渡す（業務の列を既定で持たない）。左右の矢印キーと前後の列の操作は、列単位で横に移動する。
 // 狭い幅では列を縦に積み、列の開閉（expanded・onToggle）で読む。
 kind:'Components',owner:'Board',
 // 公開入力。Web の型と照合する。
 types:{Reveal:{lane:'text',key:'number'},BoardLane:{id:'text',title:'text',items:'slot[]',empty:'slot?'},ShownLane:{id:'text',title:'text',items:'slot[]',empty:'slot?',shown:'boolean'}},
 properties:{
  label:'text',
  lanes:'BoardLane[]',
  expanded:'text[]?',
  reveal:'Reveal?',
  narrowBelow:{type:'number',default:600,note:'これより狭い幅では、列を縦に積む'},
  tools:{type:'slot?',note:'前後の列の操作と同じ行に置く、利用側の操作'},
  width:{type:'number',state:true,default:0,note:'測った幅。測る前は 0'},
  x:{type:'number',state:true,default:0,note:'横に送った量'},
  narrow:{type:'boolean',get:({width,narrowBelow}:Scope)=>width>0&&width<narrowBelow},
  placed:{type:'ShownLane[]',get:({lanes,expanded}:Scope)=>lanes.map(l=>({...l,shown:!expanded||expanded.includes(l.id)}))},
  // 見える列の数＝（幅＋間隔）÷（列の最小幅＋間隔）の切り捨て。1 以上、列の数以下。
  visible:{type:'number',get:({lanes,width,styles}:Scope)=>Math.max(1,Math.min(lanes.length||1,Math.floor((width+styles.Container.Gap)/(styles.Column.MinWidth+styles.Container.Gap))))},
  size:{type:'number',get:({width,visible,styles}:Scope)=>(width+styles.Container.Gap)/visible-styles.Container.Gap},
  tracks:{get:({lanes,size}:Scope)=>lanes.map(()=>({value:size,unit:'px' as const}))},
  paging:{type:'boolean',get:({narrow,lanes,visible}:Scope)=>!narrow&&lanes.length>visible},
  // 前後の列の操作は、端に着いた側だけ無効にする。
  first:{type:'boolean',get:({x}:Scope)=>x<=0},
  last:{type:'boolean',get:({x,width,lanes,size,styles}:Scope)=>x+width>=lanes.length*(size+styles.Container.Gap)-styles.Container.Gap-1},
  shows:{type:'text',get:({reveal,narrow,visible}:Scope)=>[reveal?.key,reveal?.lane,narrow,visible].join()}
 },
 events:{
  onToggle:{optional:true,args:['text']}
 },
 methods:{
  focus:{public:true,note:'列の並びへ焦点を移す',run:({children}:Methods)=>children.Lanes.focus()},
  measure:{args:['number'],run:({setWidth}:Methods,width:number)=>setWidth(width)},
  track:{args:['number'],run:({setX}:Methods,x:number)=>setX(x)},
  step:{args:['number'],run:({x,size,styles,children}:Methods,by:number)=>{const one=size+styles.Container.Gap;children.Lanes.scrollTo((Math.round(x/one)+by)*one,0)}},
  steer:{args:['text'],returns:'boolean',run:({narrow,step}:Methods,key:string)=>{
   if(narrow||key!=='ArrowLeft'&&key!=='ArrowRight')return false
   step(key==='ArrowRight'?1:-1)
   return true
  }},
  // 列が見えていなければ、最も近い端まで送る（見えていれば動かさない）。
  show:{run:({reveal,lanes,narrow,x,width,size,styles,children}:Methods)=>{
   const at=lanes.findIndex(l=>l.id===reveal?.lane),left=at*(size+styles.Container.Gap)
   if(!reveal||!width||at<0)return
   if(!narrow&&(left<x||left+size>x+width))children.Lanes.scrollTo(left<x?left:left+size-width,0)
   children.Column(reveal.lane)?.showPicked(!narrow)
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Tools","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Column","MinWidth","Value.216px")
  ]}
 },
 composition:{part:'Container',of:'@Region',appearance:{Direction:'Vertical',HeightMode:choose(bind('narrow'),'Auto','Fill'),MaxWidth:{value:100,unit:'%'},MinHeight:0},children:[
  {part:'Tools',of:'@Region',when:any('paging',present('tools')),appearance:{Direction:'Horizontal',Align:'Center',HeightMode:'Hug',Gap:style('Container.Gap')},children:[
   {part:'StepButton',of:'IconButton.Primary',when:bind('paging'),props:{label:str('Standard.Navigation.PreviousColumn'),disabled:bind('first'),onClick:event('step',-1)},children:[{part:'StepIcon',of:'Icon.Small',props:{icon:'previous-column'}}]},
   {part:'StepButton',id:'NextButton',of:'IconButton.Primary',when:bind('paging'),props:{label:str('Standard.Navigation.NextColumn'),disabled:bind('last'),onClick:event('step',1)},children:[{part:'StepIcon',id:'NextIcon',of:'Icon.Small',props:{icon:'next-column'}}]},
   {part:'Extra',of:'@Region',when:present('tools'),appearance:{Direction:'Horizontal',Align:'Center',Justify:'End',WidthMode:'Fill',Gap:style('Container.Gap')},children:[{value:bind('tools')}]}
  ]},
  // 選択を示し直す指示が来たとき、列の数や並べ方が変わったときに、その列と選択中のカードを見える位置へ戻す。
  {part:'Lanes',of:'@Region',props:{role:'Region',label:bind('label'),tabStop:true,ownKeys:true,onKey:event('steer'),onScroll:event('track',raised(0)),onMeasure:event('measure',raised(0)),watch:bind('shows'),onSettled:event('show')},
   appearance:choose(bind('narrow'),{Direction:'Vertical',Scroll:'Both',HeightMode:'Fill'},{Tracks:bind('tracks'),Align:'Stretch',Scroll:'Horizontal',HeightMode:'Fill',Snap:'Children',ColumnGap:style('Container.Gap')}),children:[
    {part:'Column',of:'BoardColumn.Primary',each:{of:bind('placed'),as:'lane',key:bind('lane.id')},props:{title:bind('lane.title'),count:bind('lane.items.length'),collapsible:bind('narrow'),expanded:bind('lane.shown'),onToggle:event('onToggle',bind('lane.id'))},slots:{empty:[{value:bind('lane.empty')}]},children:[{value:bind('lane.items')}]}
   ]}
 ]}
} satisfies Definition
