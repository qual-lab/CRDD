import {attr,bind,choose,type Definition,event,present,solid} from '@crdd/design'
// 項目の面・余白・無効・焦点は Radio Button が持つ。親の Radio Group の有無で見た目を変えない。
export default {
 kind:'Components',owner:'RadioButton',
 // 公開入力。Web の型と照合する。
 properties:{
  name:{type:'text?',note:'一つだけを選ぶ範囲の名前。省くと、置いた Radio Group の範囲'},
  id:'text',
  label:'text',
  description:'text?',
  checked:'boolean',
  disabled:'boolean?'
 },
 events:{
  onChange:{args:['text']}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color")}),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   // 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）。長いラベルや説明は行を伸ばし、固定高で切らない。
   attr("Container","MinHeight","Base.Interactive.Control.Height"),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Indicator","Fill",{"Default":solid("Base.Interactive.Indicator.Color"),"Disabled":"@Default"},{role:"Surface"}),
   attr("Indicator","Width","Base.Interactive.Check.Size"),
   attr("Indicator","Height","Base.Interactive.Check.Size")
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Label'},appearance:{Direction:'Horizontal',Align:'Center',FocusRing:{Offset:{value:-2,unit:'px'}}},children:[
  // 名前は名前の文だけ。説明は、別に読ませる。
  {part:'Indicator',of:'@Input',props:{role:'Radio',group:bind('name'),value:bind('id'),checked:bind('checked'),disabled:bind('disabled'),onCheck:event('onChange',bind('id')),labelledBy:'Label',describedBy:choose(present('description'),'Description')}},
  {part:'Words',of:'@Region',children:[
   {part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]},
   {part:'Description',of:'Text.BodySmall',when:present('description'),props:{tone:'Muted'},children:[{value:bind('description')}]}
  ]}
 ]}
} satisfies Definition
