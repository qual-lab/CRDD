import {attr,bind,choose,type Definition,event,present,solid,style} from '@crdd/design'
export default {
 kind:'Components',owner:'Checkbox',
 // 公開入力。Web の型と照合する。
 properties:{
  checked:'boolean',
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
   attr("Indicator","Fill",solid("Base.Interactive.Indicator.Color"),{role:"Surface"}),
   attr("Indicator","Width","Base.Interactive.Check.Size"),
   attr("Indicator","Height","Base.Interactive.Check.Size"),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Message.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 composition:{part:'Root',of:'@Region',children:[
  {part:'Container',of:'@Region',props:{role:'Label'},appearance:{Direction:'Horizontal',Align:'Center',Background:{Fill:style('Background.Fill')},FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width'),Offset:{value:-2,unit:'px'}}},children:[
   {part:'Indicator',of:'@Input',props:{role:'Checkbox',checked:bind('checked'),disabled:bind('disabled'),invalid:present('error'),onCheck:event('onChange'),
    // 名前は名前の文だけ。説明とエラーは、別に読ませる。
    labelledBy:'Label',describedBy:[choose(present('description'),'Description'),choose(present('error'),'Message')]}},
   {part:'Words',of:'@Region',children:[
    {part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]},
    {part:'Description',of:'Text.BodySmall',when:present('description'),props:{tone:'Muted'},children:[{value:bind('description')}]}
   ]}
  ]},
  {part:'Message',of:'Text.BodySmall',when:present('error'),props:{role:'Alert'},children:[{value:bind('error')}]}
 ]},
 contrast:[
  {front:'Message',outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
