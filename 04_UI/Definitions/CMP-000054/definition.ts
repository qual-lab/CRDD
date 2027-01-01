import {attr,bind,choose,concat,type Definition,equals,not,present,solid,style} from '@crdd/design'
import type {TimelineMarkerScope as Scope} from '@ui/Standard/TimelineMarker'
const before=equals('side','before'),after=equals('side','after')
const name=concat(choose(present('label'),concat(bind('label'),' '),''),bind('dateText'))
export default {
 kind:'Components',owner:'TimelineMarker',
 types:{MarkerSide:['before','after']},
 properties:{
  at:{type:'number',note:'日付の位置。時間の領域に対する割合'},
  window:{type:'number[]?',note:'見えている範囲の始めと終わり（時間の領域に対する割合）。省くと全体'},
  dateText:'text',
  label:{type:'text?',note:'印の種類の名前（期限・節目など）。読み上げに日付と続ける'},
  // 見えている範囲のどちら側の外にあるか。
  side:{type:'MarkerSide?',get:({at,window}:Scope)=>at<(window?.[0]??0)?'before':at>(window?.[1]??1)?'after':undefined},
  offset:{type:'number',get:({at,window,side}:Scope)=>(side==='before'?window?.[0]??0:side==='after'?1-(window?.[1]??1):at-.5)*100},
  size:{type:'number',get:({styles}:Scope)=>styles.Mark.Width}
 },
 styles:{
  'Primary, Milestone':{
   extends:{from:'Frame.Base',parts:['Container.MinHeight','Container.MaxHeight','Container.ZIndex','Container.TranslateY','Container.Rotate','Container.ScaleX','Container.ScaleY','Plane.Opacity'],reason:'横の位置は日付から決まり、大きさは印（Mark）が持つ。高さの範囲、重なり順、縦の移動、日付の位置を中心にした回転と拡縮、透明度を受け継ぐ。印の出入りは見えている範囲で決まり Timeline の中で行うため、動きは受け継がない'},
   tokens:[
   attr("Mark","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"}),
   attr("Mark","Width","Value.9px"),
   // 範囲の外の文字と、見えている範囲の端との間。
   attr("Outside","PaddingInline","Base.Spacing.L2.Size")
  ]
  }
 },
 // 範囲の中では日付の位置を中心に印を描き、外では、範囲の端に向きと元の日付の文字を出す。選択と焦点は行が持つ。
 composition:{part:'Full',of:'Tooltip.Primary',props:{label:name,show:not(present('side'))},children:[{part:'Container',of:'@Region',root:true,props:{role:choose(present('side'),'None','Picture'),label:choose(not(present('side')),name)},
  appearance:choose(present('side'),{Position:'Absolute',Anchor:choose(before,'Left','Right'),X:{value:bind('offset'),unit:'%'},PaddingInline:style('Outside.PaddingInline')},{Position:'Absolute',Anchor:'Center',X:{value:bind('offset'),unit:'%'},Width:{value:bind('size'),unit:'px'},Height:{value:bind('size'),unit:'px'}}),children:[
   {part:'Mark',of:'@Region',when:not(present('side')),appearance:choose(equals('variant','Milestone'),{HeightMode:'Fill',Rotate:45,Fill:style('Mark.Fill')},{HeightMode:'Fill',Radius:{value:50,unit:'%'},Fill:style('Mark.Fill')})},
   {group:[{part:'Outside',of:'Text.BodySmall',omit:[{parts:["Container.Position","Container.Anchor","Container.X","Container.Y","Container.Left","Container.Right","Container.Top","Container.Bottom"],reason:"位置は日付と見えている範囲から決まる"}],props:{lines:'Keep'},
   children:[{value:concat(choose(before,'← ',''),choose(present('label'),concat(bind('label'),' '),''),bind('dateText'),choose(after,' →',''))}]}],when:present('side')}
  ]}]}
} satisfies Definition
