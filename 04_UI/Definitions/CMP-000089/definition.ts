import {attr,bind,choose,type Definition,equals,event,not,solid} from '@crdd/design'
import type {PopoverMethods as Methods,PopoverScope as Scope} from '@ui/Standard/Popover'
export default {
 kind:'Components',owner:'Popover',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  trigger:{type:'slot',count:1,properties:{open:'boolean'},events:{toggle:{note:'開閉を切り替える。起点の操作から呼ぶ'}}},
  children:{type:'slot',events:{close:{optional:true,note:'閉じて、起点へ焦点を戻す'}}},
  pinned:{type:'text|boolean?',note:'true は開いたまま流れの中に置く。Anchored は、利用側の外枠の下端・終端にそろえて重ねる'},
  opened:{type:'boolean',state:true,default:false},
  fixed:{type:'boolean',get:({pinned}:Scope)=>!!pinned},
  open:{type:'boolean',get:({pinned,opened}:Scope)=>!!pinned||opened}
 },
 methods:{
  toggle:{run:({open,setOpened}:Methods)=>setOpened(!open)},
  close:{run:({setOpened,children}:Methods)=>{setOpened(false);children.Trigger.focus()}},
  dismiss:{args:['text'],run:({setOpened,close}:Methods,why:string)=>{if(why==='Escape')close();else setOpened(false)}}
 },
 styles:{
  Primary:{
   extends:{from:'Frame.Base',parts:['Container.WidthMode','Container.Width','Container.MinWidth','Container.MaxWidth','Container.MaxHeight','Container.TranslateX','Container.TranslateY','Container.Rotate','Container.ScaleX','Container.ScaleY','Container.TransformOrigin','Plane.Opacity'],reason:'高さは中身と画面の端から決まる。幅と高さの上限、変形、透明度を受け継ぐ。位置は起点と画面の端、重なり順は重ねた面どうしの順が決めるため受け継がない。出入りはブラウザーの最前面の表示が行い、消える前の姿を保てないため、動きは受け継がない'},
   tokens:[
   attr("Plane","Blur","Base.Structural.Floating.Blur"),
   attr("Plane","Material","Base.Structural.Floating.Material"),
   attr("Plane","Shadow","Base.Structural.Floating.Shadow"),
   attr("Background","Fill",solid("Base.Structural.Floating.Color")),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Floating.Radius"),
   attr("Container","PaddingInline","Value.5px"),
   attr("Container","PaddingBlock","Value.5px"),
   // 浮遊面の幅の下限・上限と、画面の端に残す間隔。
   attr("Container","MinWidth","Value.145px"),
   attr("Container","MaxWidth","Value.340px"),
   attr("Edge","MarginInline","Base.Spacing.L3.Size"),
   // 起点と浮遊面の間。開く向き（上・下）と固定表示で同じ値を使う。
   attr("Anchor","Offset","Base.Spacing.L2.Size")
  ]
  }
 },
 // pinned は、開いたままの姿を並べて比べるときと、利用側の外枠へ寄せて重ねるときだけ使う。
 composition:{group:[
  {part:'Trigger',of:'@Region',props:{role:'Target',expanded:bind('open'),controls:'Container'},children:[{slot:'trigger',id:'Origin',props:{open:bind('open'),toggle:event('toggle')}}]},
  {part:'Container',of:'@Region',when:bind('open'),props:{role:'Popup',label:bind('label'),anchor:choose(not('fixed'),'Trigger'),onDismiss:event('dismiss')},
   appearance:choose('fixed',choose(equals('pinned','Anchored'),{Scroll:'Both',Shadow:'None',Position:'Absolute',Top:{value:100,unit:'%'},Right:0},{Scroll:'Both',Shadow:'None'}),{Scroll:'Both'}),
   children:[{slot:'children',id:'Content',props:{close:event('close')}}]}
 ]}
} satisfies Definition
