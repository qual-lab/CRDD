import {attr,bind,choose,type Definition,event,present,solid,style} from '@crdd/design'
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
   attr("Indicator","Fill",{"Default":"Base.Interactive.Field.Fill","Selected":solid("Base.Interactive.Indicator.Color")},{role:"Surface"}),
   attr("Indicator","Width","Base.Interactive.Check.Size"),
   attr("Indicator","Height","Base.Interactive.Check.Size"),
   attr("IndicatorBorder","Width","Base.Structural.Divider.Width"),
   attr("IndicatorBorder","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Selected":solid("Base.Interactive.Indicator.Color")}),
   attr("Dot","Fill",solid("Base.Accent.OnAccent.Color"),{graphic:true})
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Label'},appearance:{Direction:'Horizontal',Align:'Center',FocusRing:{Offset:{value:-2,unit:'px'}}},children:[
  // 標準の入力を、見えないまま印の全面に重ね、印の枠・面・点は定義で描く。
  {part:'Indicator',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',WidthMode:'Fixed',HeightMode:'Fixed',Radius:{value:50,unit:'%'},Border:{Width:style('IndicatorBorder.Width'),Fill:style('IndicatorBorder.Fill'),Style:'Solid'}},children:[
   // 名前は名前の文だけ。説明は、別に読ませる。
   {part:'Choice',of:'@Input',props:{role:'Radio',group:bind('name'),value:bind('id'),checked:bind('checked'),disabled:bind('disabled'),onCheck:event('onChange',bind('id')),labelledBy:'Label',describedBy:choose(present('description'),'Description')},appearance:{Position:'Absolute',Left:0,Top:0,Width:{value:100,unit:'%'},Height:{value:100,unit:'%'},Opacity:0}},
   {part:'Dot',of:'Icon.XXSmall',when:bind('checked'),props:{source:{viewBox:'0 0 24 24',path:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',fill:'Current'}}}
  ]},
  {part:'Words',of:'@Region',children:[
   {part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]},
   {part:'Description',of:'Text.BodySmall',when:present('description'),props:{tone:'Secondary'},children:[{value:bind('description')}]}
  ]}
 ]},
 contrast:[
  // 印は、選ばれているときだけ示す。
  {front:'Dot',back:'Indicator',without:'Default'}
 ]
} satisfies Definition
