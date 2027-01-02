import {all,attr,bind,choose,concat,not,present,type Definition,solid,str,style} from '@crdd/design'
import type {ProgressBarScope as Scope} from '@ui/Standard/ProgressBar'
export default {
 kind:'Components',owner:'ProgressBar',
 types:{ProgressTone:['Default','Success','Warning','Error'],ProgressAmount:{done:'number',total:'number',ratio:'number'},Percent:{value:'number',unit:'text'}},
 properties:{
  title:{type:'text',note:'何の進み具合か（例：完了）。showTitle が false でも読み上げの名前に使う'},
  showTitle:{type:'boolean',default:true,note:'見出しを棒の左に出すか。何の進み具合かが置き場所から分かるときだけ false にする'},
  total:'number',
  done:'number|empty',
  tone:{type:'ProgressTone',default:'Default',note:'利用側が決め、100％でも自動で Success にしない'},
  unavailable:{type:'slot?',note:'算出できないときの表示。省くと「未算出」の文言'},
  value:{type:'slot?',note:'数値の表示。省くと「done / total」'},
  // 分母がある 0％と、算出できない場合（done が null、total が 0 以下、有限でない）を区別する。割合は 0 から 1 に収める。
  amount:{type:'ProgressAmount?',get:({done,total}:Scope)=>done!==null&&Number.isFinite(done)&&Number.isFinite(total)&&total>0?{done,total,ratio:Math.min(1,Math.max(0,done/total))}:undefined,note:'進み具合。算出できないときは、ない'},
  filled:{type:'Percent',get:({amount}:Scope)=>({value:(amount?.ratio??0)*100,unit:'%' as const}),note:'棒の長さ'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Track","Fill",solid("Base.Data.ProgressTrack.Color")),
   attr("Track","Height","Value.9px"),
   attr("Track","Radius","Value.3px"),
   attr("Fill","Fill",{"Default":solid("Base.Data.Progress.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color")},{role:"Surface"}),
   // 値と、値の代わりに出す文字は主情報。見出しは置いた場所の文字色に従い、補足の中では補足になる。
   attr("Value","Fill",solid("Base.Structural.Foreground.Color")),
   attr("UnavailableText","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Container","Gap","Base.Spacing.L4.Size"),
   attr("Track","MinWidth","Value.48px"),
   attr("Value","MinWidth","Value.0")
  ]}
 },
 composition:{part:'Container',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center'},children:[
  {part:'Title',of:'Text.BodyMedium',when:bind('showTitle'),children:[{value:bind('title')}]},
  {part:'Spoken',of:'@Text',when:all(not('showTitle'),not(present('amount'))),props:{spoken:true},children:[{value:bind('title')}]},
  {group:[
   {part:'Track',of:'@Region',props:{role:'ProgressBar',label:bind('title'),min:0,max:bind('amount.total'),value:bind('amount.done')},
    appearance:{WidthMode:'Fill',Overflow:'Clip'},children:[
     {part:'Fill',of:'@Region',props:{kind:bind('tone')},appearance:{Width:bind('filled'),HeightMode:'Fill'}}
    ]},
   {part:'Value',of:'Text.BodyMedium',props:{lines:'Keep'},children:[{value:choose(present('value'),bind('value'),concat(bind('done'),' / ',bind('total')))}]}
  ],when:present('amount')},
  {part:'UnavailableText',of:'@Region',when:not(present('amount')),appearance:{Direction:'Horizontal',Text:{Fill:style('UnavailableText.Fill')}},children:[{part:'Unavailable',of:'Text.BodyMedium',children:[{value:choose(present('unavailable'),bind('unavailable'),str('Standard.State.Uncalculated'))}]}]}
 ]},
 contrast:[
  {front:'UnavailableText',back:'Track'},
  {role:'Base.Data.Progress.Color',back:'Track',name:'進み具合の塗りと溝',kind:'graphic'}
 ]
} satisfies Definition
