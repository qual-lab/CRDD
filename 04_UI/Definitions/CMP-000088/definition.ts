import {attr,bind,choose,type Definition,event,solid} from '@crdd/design'
import type {DialogMethods as Methods} from '@ui/Standard/Dialog'
export default {
 kind:'Components',owner:'Dialog',
 // 公開入力。Web の型と照合する。
 properties:{
  full:{type:'boolean',default:false,note:'画面いっぱいに広げる'},
  title:'text',
  open:{type:'boolean',default:true,note:'開いているか。戻る操作の後に進む操作で開き直せるようにするときは、置いたまま open で開閉する'},
  closeOnBack:{type:'boolean',default:false,note:'表示環境の戻る操作で閉じる。false では、戻る操作は対話を閉じずにそのまま働く'},
  children:'slot'
 },
 events:{
  cancel:{note:'閉じる要求。close・Esc・戻る操作のどれでも一度だけ届く'},
  reopen:{optional:true,note:'戻る操作で閉じた後に、進む操作で開き直す要求'}
 },
 methods:{
  close:{public:true,run:({children}:Methods)=>children.Container.dismiss(),note:'利用者が閉じる。closeOnBack では、開いたときの分だけ戻ってから cancel を届ける。閉じる途中で重ねて呼んでも一度だけ働く'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Plane","Blur","Base.Structural.Floating.Blur"),
   attr("Plane","Material","Base.Structural.Floating.Material"),
   attr("Plane","Shadow","Base.Structural.Floating.Shadow"),
   attr("Background","Fill",solid("Base.Structural.Floating.Color")),
   // 後ろの画面を覆う暗幕。
   attr("Scrim","Fill",solid("Base.Structural.Scrim.Color"),{role:"Surface"}),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Name","Fill",solid("Base.Structural.Strong.Color")),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Surface.Radius"),
   attr("Container","MaxWidth","Value.480px"),
   attr("Container","PaddingInline","Value.20px"),
   attr("Container","PaddingBlock","Base.Structural.Panel.PaddingBlock"),
   attr('Title.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Dialog',label:bind('title'),open:bind('open'),backToClose:bind('closeOnBack'),onDismiss:event('cancel'),onReopen:event('reopen')},
  appearance:choose('full',{Flow:'Text',Scroll:'Both',MaxWidth:'None',MaxHeight:'None',Width:{value:100,unit:'%'},Height:{value:100,unit:'%'},Left:0,Right:0},{Flow:'Text',Scroll:'Both'}),children:[
  {part:'Title',of:'Text.HeadingMedium',props:{role:'Strong'},children:[{part:'Name',of:'@Text',children:[{value:bind('title')}]}]},
  {value:bind('children')}
 ]}
} satisfies Definition
