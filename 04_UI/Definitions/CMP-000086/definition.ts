import {attr,bind,choose,type Definition,equals,not,solid,style} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const indicatorMark='Value.8px'
// 状態は意味上の種別。操作状態は持たない（印は操作を受けない）。対象の操作状態・焦点は対象の部品が持つ。
// 印の外周（Ring）は置いた場所の面との境目を作る。帯の上でも面の色を親から指定せず、通常の面の色を使う。
export default {
 kind:'Components',owner:'Indicator',
 types:{IndicatorTone:['Accent','Warning','Error'],IndicatorPlacement:['TopStart','TopEnd']},
 properties:{
  children:{type:'slot',count:1},
  description:{type:'text',note:'印の意味。見える文字で理由を示すときは、利用側が対象の近くに置く'},
  show:{type:'boolean',default:true,note:'false の間は、印も説明も付けない'},
  tone:{type:'IndicatorTone',default:'Accent'},
  placement:{type:'IndicatorPlacement',default:'TopStart'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Mark","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Warning":solid("Base.Functional.WarningMark.Color"),"Error":solid("Base.Functional.ErrorMark.Color")},{role:"Surface"}),
   attr("Mark","Width",indicatorMark),
   attr("Mark","Height",indicatorMark),
   attr("Mark","Radius","Value.4px"),
   attr("Ring","Fill",solid("Base.Structural.Surface.Color"),{role:"Line"}),
   attr("Ring","Width","Base.Structural.Divider.Width",{role:"Line"})
  ]}
 },
 // 印は対象の角へ重ね、対象の寸法・位置・Tab の順序を変えない。意味は対象の説明として読み上げる。
 composition:{group:[
  {part:'Container',of:'@Region',when:bind('show'),appearance:{Direction:'Horizontal',Align:'Stretch',Flow:'Inline'},children:[
   {part:'Subject',of:'@Region',props:{role:'Target',describedBy:'Meaning'},children:[{slot:'children',id:'Content'}]},
   // 縁は印の外側に足す。角丸は縁が持ち、印を切り抜く。
   {part:'Ring',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Top:0,Left:choose(equals('placement','TopStart'),0),Right:choose(equals('placement','TopEnd'),0),Radius:style('Mark.Radius'),Overflow:'Clip'},children:[
    {part:'Mark',of:'@Region',props:{decorative:true,kind:bind('tone')}}
   ]},
   {part:'Meaning',of:'@Text',props:{spoken:true},children:[{value:bind('description')}]}
  ]},
  {slot:'children',id:'Plain',when:not('show')}
 ]}
} satisfies Definition
