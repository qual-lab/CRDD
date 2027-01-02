import {all,attr,bind,choose,type Definition,event,not,present,solid,style} from '@crdd/design'
export default {
 kind:'Components',owner:'Checkbox',
 // 公開入力。Web の型と照合する。
 properties:{
  checked:'boolean',
  mixed:{type:'boolean?',note:'まとめて選ぶ項目の、一部だけが選ばれているか。checked より優先して示す'},
  label:'text',
  disabled:'boolean?',
  description:'text?',
  error:'text?'
 },
 events:{
  onChange:{args:['boolean']}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color")}),
   attr("Container","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   // 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）。長いラベルや説明は行を伸ばし、固定高で切らない。Tabs・Menu Item の行の高さとは別に持つ。
   attr("Container","MinHeight","Base.Interactive.Control.Height"),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Indicator","Fill",{"Default":"Base.Interactive.Field.Fill","Selected":solid("Base.Interactive.Indicator.Color")},{role:"Surface"}),
   attr("Indicator","Width","Base.Interactive.Check.Size"),
   attr("Indicator","Height","Base.Interactive.Check.Size"),
   attr("Indicator","Radius","Value.4px"),
   attr("IndicatorBorder","Width","Base.Structural.Divider.Width"),
   attr("IndicatorBorder","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Selected":solid("Base.Interactive.Indicator.Color"),"Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Check","Fill",solid("Base.Accent.OnAccent.Color"),{graphic:true}),
   attr("Partly","Fill",solid("Base.Accent.OnAccent.Color"),{graphic:true}),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Message.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 composition:{part:'Root',of:'@Region',children:[
  {part:'Container',of:'@Region',props:{role:'Label'},appearance:{Direction:'Horizontal',Align:'Center',Background:{Fill:style('Background.Fill')},FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width'),Offset:{value:-2,unit:'px'}}},children:[
   // 標準の入力を、見えないまま印の全面に重ね、印の枠・面・図柄は定義で描く。
   {part:'Indicator',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',WidthMode:'Fixed',HeightMode:'Fixed',Radius:style('Indicator.Radius'),Border:{Width:style('IndicatorBorder.Width'),Fill:style('IndicatorBorder.Fill'),Style:'Solid'}},children:[
   {part:'Choice',of:'@Input',props:{role:'Checkbox',checked:bind('checked'),mixed:bind('mixed'),disabled:bind('disabled'),invalid:present('error'),onCheck:event('onChange'),
    // 名前は名前の文だけ。説明とエラーは、別に読ませる。
    labelledBy:'Label',describedBy:[choose(present('description'),'Description'),choose(present('error'),'Message')]},appearance:{Position:'Absolute',Left:0,Top:0,Width:{value:100,unit:'%'},Height:{value:100,unit:'%'},Opacity:0}},
   {part:'Check',of:'Icon.XXSmall',when:all('checked',not('mixed')),props:{icon:'check'}},
   {part:'Partly',of:'Icon.XXSmall',when:bind('mixed'),props:{source:{viewBox:'0 0 24 24',path:'M4 12h16'}}}
   ]},
   {part:'Words',of:'@Region',children:[
    {part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]},
    {part:'Description',of:'Text.BodySmall',when:present('description'),props:{tone:'Secondary'},children:[{value:bind('description')}]}
   ]}
  ]},
  {part:'Message',of:'Text.BodySmall',when:present('error'),props:{role:'Alert'},children:[{value:bind('error')}]}
 ]},
 contrast:[
  // 印は、選ばれているときだけ示す。
  {front:['Check','Partly'],back:'Indicator',without:'Default'},
  {front:'Message',outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
