import {all,any,attr,bind,choose,type Definition,event,solid} from '@crdd/design'
import type {TooltipMethods as Methods} from '@ui/Standard/Tooltip'
export default {
 kind:'Components',owner:'Tooltip',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  children:{type:'slot',count:1},
  description:{type:'boolean',default:false,note:'説明を、対象の読み上げにも足すか'},
  show:{type:'boolean',default:true,note:'説明を出すか。false の間も対象はそのまま残す'},
  opened:{type:'boolean',state:true,default:false}
 },
 methods:{
  reach:{args:['boolean'],run:({setOpened}:Methods,on:boolean)=>setOpened(on)}
 },
 styles:{
  Primary:{
   extends:{from:'Frame.Base',parts:['Container.MinWidth','Container.MaxWidth','Container.MaxHeight','Container.TranslateX','Container.TranslateY','Container.Rotate','Container.ScaleX','Container.ScaleY','Container.TransformOrigin','Plane.Opacity'],reason:'幅と高さは文字の量と画面の端から決まる。寸法の範囲、変形、透明度を受け継ぐ。位置は起点と画面の端が決め、常に最も手前に出すため、位置と重なり順は受け継がない。出入りはブラウザーの最前面の表示が行い、消える前の姿を保てないため、動きは受け継がない'},
   tokens:[
   attr("Background","Fill",solid("Base.Structural.Floating.Color")),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Floating.Radius"),
   attr("Container","PaddingInline","Value.10px"),
   attr("Container","PaddingBlock","Value.5px"),
   attr("Text","FontSize","Base.Typography.Control.FontSize"),
   attr("Text","LineHeight","Base.Typography.Heading.LineHeight"),
   attr("Text","FontFamily","Base.Typography.Sans.FontFamily"),
   // 起点との間と、画面の端に残す間隔。
   attr("Anchor","Offset","Base.Spacing.L3.Size"),
   attr("Edge","MarginInline","Value.5px"),
   attr("Container","MaxWidth","Value.360px"),
   attr("Text","FontWeight","Base.Typography.Regular.FontWeight")
  ]
  }
 },
 // 触れている間と、キーボードで焦点が届いている間だけ出す。出していない説明は、対象の読み上げに足すとき（description）だけ作っておく。位置と、一度に一つだけ出すことは、最前面の領域の共通の動作が受け持つ。
 composition:{group:[
  {part:'Trigger',of:'@Region',props:{role:'Target',describedBy:choose(all('description','show'),'Tip'),onPoint:event('reach'),onReach:event('reach')},children:[{slot:'children',id:'Subject'}]},
  {part:'Tip',of:'@Region',when:all('show',any('opened','description')),props:{role:'Tooltip',open:bind('opened'),anchor:'Trigger',align:'Center',delay:320,onDismiss:event('reach',false)},children:[
   {part:'Words',of:'@Text',props:{lines:'Written'},children:[{value:bind('label')}]}
  ]}
 ]}
} satisfies Definition
