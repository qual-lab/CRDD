import {all,attr,bind,type Definition,event,not,raised,solid} from '@crdd/design'
import type {SplitterMethods as Methods,SplitterScope as Scope} from '@ui/Standard/Splitter'
/** この部品の中で一緒に変える値。 */
const splitHit='Value.20px',grip='Value.4px',handle='Value.48px',gripRadius='Value.2px'
/** 隣り合う領域の境界。Horizontal は上下、Vertical は左右に分ける。値は利用側の単位（既定は割合）で、比率・上下限・開閉・狭い幅での切替・復元は利用側（親の方式）が持つ。
 *  押している間（ドラッグ中）は Pressed。焦点の輪は境界そのものに描く。操作できないときは、場所も要らなければ hidden、場所を残すなら disabled にする。 */
export default {
 kind:'Components',owner:'Splitter',
 types:{SplitterRange:{value:'number',min:'number',max:'number'}},
 properties:{
  orientation:{type:'text?',of:['Vertical','Horizontal']},
  value:'number',
  min:{type:'number',default:20},
  max:{type:'number',default:80},
  step:{type:'number',default:2},
  label:'text',
  hidden:'boolean?',
  disabled:{type:'boolean?',note:'境界の場所だけを残し、ドラッグ・キー操作・Tab での移動を止める'},
  from:{type:'number',state:true,default:0,note:'ドラッグを始めたときの値'},
  /** 読み上げる値。 */
  spoken:{type:'SplitterRange',get:({value,min,max}:Scope)=>({value:Math.round(value),min:Math.round(min),max:Math.round(max)})}
 },
 events:{
  length:{returns:'number',note:'値の 100 に当たる長さ（px）を返す。動かした長さを値へ換算する'},
  onChange:{args:['number'],note:'値が替わったときだけ知らせる'},
  onGrab:{optional:true,note:'ドラッグの始まり'},
  onCancel:{optional:true,note:'Esc か取消で、ドラッグをやめた。渡すと、始まる前の値へ戻すのは利用側になる。省くと onChange で始めの値を知らせる'}
 },
 methods:{
  measure:{public:true,returns:'number[]',note:'表示領域での位置と大きさ（左・上・幅・高さ）',run:({children,disabled}:Methods)=>(disabled?children.Fixed:children.Container)?.measure()??[0,0,0,0]},
  /** 範囲に収めて丸め、替わったときだけ知らせる。 */
  send:{args:['number'],run:({value,min,max,onChange}:Methods,to:number)=>{
   const next=Math.min(max,Math.max(min,Math.round(to)))
   if(next!==value)onChange(next)
  }},
  /** 動かした長さを、始めの値からの差にする。 */
  drag:{args:['text','number','number'],run:({variant,value,from,setFrom,length,send,onChange,onGrab,onCancel}:Methods,phase:string,x:number,y:number)=>{
   if(phase==='Start'){setFrom(value);onGrab?.()}
   if(phase==='Cancel'){if(onCancel)onCancel();else onChange(from)}
   const total=phase==='Move'?length():0
   if(total>0)send(from+(variant==='Vertical'?x:y)/total*100)
  }},
  press:{args:['text'],returns:'boolean',run:({variant,value,min,max,step,send}:Methods,key:string)=>{
   const [back,on]=variant==='Vertical'?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'],
    to=key==='Home'?min:key==='End'?max:key===back?value-step:key===on?value+step:undefined
   if(to!==undefined)send(to)
   return to!==undefined
  }}
 },
 styles:{
  Vertical:{
   select:{orientation:'Vertical'},
   extends:{from:'Frame.Base',parts:['Container.Width','Plane.Opacity'],reason:'長さは分ける領域に従う。占有する太さと透明度だけを持つ。位置・重なり順・変形は、境界と操作する場所がずれるため受け継がない。常に表示し、動かせる属性の状態もないため、動きも受け継がない'},
   tokens:[
   attr("Container","Width",splitHit),
   attr("HitArea","Width",splitHit),
   attr("HitArea","Height","Value.100%"),
   attr("Grip","Width",grip),
   attr("Grip","Height",handle),
   attr("Grip","Radius",gripRadius),
   attr("Grip","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Hover":solid("Base.Accent.Default.Color"),"Pressed":solid("Base.Accent.Default.Color")},{role:"Surface"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color"))
  ]
  },
  Horizontal:{
   select:{orientation:'Horizontal'},
   extends:{from:'Frame.Base',parts:['Container.Height','Plane.Opacity'],reason:'長さは分ける領域に従う。占有する太さと透明度だけを持つ。位置・重なり順・変形は、境界と操作する場所がずれるため受け継がない。常に表示し、動かせる属性の状態もないため、動きも受け継がない'},
   tokens:[
   attr("Container","Height","Value.10px"),
   attr("HitArea","Width","Value.100%"),
   attr("HitArea","Height",splitHit),
   attr("Grip","Width",handle),
   attr("Grip","Height",grip),
   attr("Grip","Radius",gripRadius),
   attr("Grip","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Hover":solid("Base.Accent.Default.Color"),"Pressed":solid("Base.Accent.Default.Color")},{role:"Surface"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color"))
  ]
  }
 },
 composition:{group:[
  // 動かせない境界は、値を持たない区切りとして読み上げる。
  {part:'Container',id:'Fixed',of:'@Region',root:true,when:all('disabled',not('hidden')),props:{role:'Separator',orientation:bind('variant')}},
  {part:'Container',of:'@Region',root:true,when:all(not('disabled'),not('hidden')),
   props:{role:'Separator',label:bind('label'),orientation:bind('variant'),value:bind('spoken.value'),min:bind('spoken.min'),max:bind('spoken.max'),tabStop:true,
    onDrag:event('drag',raised(0),raised(1),raised(2)),onKey:event('press',raised(0))},
   appearance:{Align:'Center',Justify:'Center',ZIndex:1},children:[
    // 占有より広い、操作を受ける場所。隣の領域に重なる。
    {part:'HitArea',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute'}},
    {part:'Grip',of:'@Region',props:{role:'Rule'},appearance:{WidthMode:'Fixed',HeightMode:'Fixed'}}
   ]}
 ]}
} satisfies Definition
