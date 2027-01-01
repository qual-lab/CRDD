import {attr,bind,choose,concat,type Definition,equals,not,present,solid,style} from '@crdd/design'
import type {TimelineBarScope as Scope} from '@ui/Standard/TimelineBar'
const before=equals('side','before'),after=equals('side','after')
const name=concat(choose(present('label'),concat(bind('label'),' '),''),bind('startText'),' – ',bind('endText'))
export default {
 kind:'Components',owner:'TimelineBar',
 types:{BarSide:['before','after']},
 properties:{
  start:{type:'number',note:'期間の始めの位置。時間の領域に対する割合'},
  end:{type:'number',note:'期間の終わりの位置。始めと同じでも、最小の幅で描く'},
  window:{type:'number[]?',note:'見えている範囲の始めと終わり（時間の領域に対する割合）。省くと全体'},
  startText:'text',
  endText:'text',
  label:{type:'text?',note:'帯の種類の名前（期間など）。読み上げに日付と続ける'},
  // 始めと終わりが逆でも、幅を負にしない。
  from:{type:'number',get:({start,end}:Scope)=>Math.min(start,end)},
  to:{type:'number',get:({start,end}:Scope)=>Math.max(start,end)},
  // 見えている範囲のどちら側の外にあるか。
  side:{type:'BarSide?',get:({from,to,window}:Scope)=>to<(window?.[0]??0)?'before':from>(window?.[1]??1)?'after':undefined},
  offset:{type:'number',get:({from,window,side}:Scope)=>(side==='before'?window?.[0]??0:side==='after'?1-(window?.[1]??1):Math.max(from,window?.[0]??0))*100},
  length:{type:'number',get:({from,to,window}:Scope)=>Math.max(0,Math.min(to,window?.[1]??1)-Math.max(from,window?.[0]??0))*100},
  earlier:{type:'boolean',get:({from,window}:Scope)=>from<(window?.[0]??0)},
  later:{type:'boolean',get:({to,window}:Scope)=>to>(window?.[1]??1)}
 },
 styles:{
  Primary:{
   extends:{from:'Frame.Base',parts:['Container.MinHeight','Container.MaxHeight','Container.ZIndex','Container.TranslateY','Container.ScaleY','Plane.Opacity'],reason:'横の位置と幅は日付から決まる。高さの範囲、重なり順、縦の移動と拡縮、透明度を受け継ぐ。回すと帯の両端が日付の位置からずれるため、回転は受け継がない。帯の出入りは見えている範囲で決まり Timeline の中で行うため、動きは受け継がない'},
   tokens:[
   attr("Bar","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"}),
   attr("Bar","Height","Value.12px"),
   attr("Bar","MinWidth","Value.7px"),
   attr("Bar","Radius","Value.3px"),
   attr("OutsideText","Fill",solid("Base.Structural.Foreground.Color")),
   // 期間の外へ続く端の切り欠きの深さ。
   attr("Notch","Width","Value.7px"),
   attr("Outside","PaddingInline","Base.Spacing.L2.Size")
  ]
  }
 },
 // 縦は行の中央に置く。範囲の外へ続く端は矢じりで示し、全体が外にあるときは、範囲の端に向きと元の日付の文字を出す。
 composition:{part:'Full',of:'Tooltip.Primary',props:{label:name,show:not(present('side'))},children:[{part:'Container',of:'@Region',root:true,props:{role:choose(present('side'),'None','Picture'),label:choose(not(present('side')),name)},
  appearance:choose(present('side'),{Position:'Absolute',Anchor:choose(before,'Left','Right'),X:{value:bind('offset'),unit:'%'},PaddingInline:style('Outside.PaddingInline'),Text:{Fill:style('OutsideText.Fill')}},
   {Position:'Absolute',Anchor:'Left',X:{value:bind('offset'),unit:'%'},Width:{value:bind('length'),unit:'%'},MinWidth:style('Bar.MinWidth'),Height:style('Bar.Height'),Radius:style('Bar.Radius'),Fill:style('Bar.Fill'),Pointed:{start:bind('earlier'),end:bind('later'),depth:style('Notch.Width')}}),children:[
   {group:[{part:'Outside',of:'Text.BodySmall',omit:[{parts:["Container.Position","Container.Anchor","Container.X","Container.Y","Container.Left","Container.Right","Container.Top","Container.Bottom"],reason:"位置は日付と見えている範囲から決まる"}],props:{lines:'Keep'},
   children:[{value:concat(choose(before,'← ',''),choose(present('label'),concat(bind('label'),' '),''),choose(before,bind('endText'),bind('startText')),choose(after,' →',''))}]}],when:present('side')}
  ]}]},
 contrast:[
  {front:'OutsideText',outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
