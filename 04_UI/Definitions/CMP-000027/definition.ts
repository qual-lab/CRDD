import {any,attr,bind,choose,type Definition,equals,event,not,present,solid,str,style} from '@crdd/design'
/** 入力欄の面・枠・文字。Form Field の内と外で同じにする。 */
const face={Background:{Fill:style('Background.Fill')},Border:{Fill:style('Border.Fill'),Width:style('Border.Width'),Style:style('Border.Style')},Radius:style('Container.Radius'),PaddingInline:style('Container.PaddingInline'),PaddingBlock:0,Height:style('Container.Height'),Opacity:style('Container.Opacity'),FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')},Text:{FontFamily:style('Text.FontFamily'),FontSize:style('Text.FontSize'),FontWeight:style('Text.FontWeight'),LineHeight:style('Text.LineHeight')}}
// Date と DateTime は外観を共有する。2番目の Variant は先頭の値を参照する。
export default {
 kind:'Components',owner:'DateField',
 // 公開入力。Web の型と照合する。
 properties:{
  max:'text?',
  min:'text?',
  readOnly:'boolean?',
  label:'text',
  error:'text?',
  value:'text',
  required:'boolean?',
  disabled:'boolean?',
  invalid:{type:'boolean?',note:'値に誤りがあるか。枠の色と読み上げの両方に示す'},
  region:{type:'text',variants:['DateTime'],note:'値がどの地域の日時か'},
  inField:{type:'boolean',condition:'Field',note:'外側（Form Field など）が、入力の名前と説明を示す'},
  named:{get:choose(present('region'),str('Standard.Format.Qualified',{label:bind('label'),detail:bind('region')}),bind('label'))}
 },
 events:{
  onChange:{args:['text']}
 },
 styles:{
  'Date, DateTime':{tokens:[
   attr("Background","Fill",solid("Base.Structural.Surface.Color")),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"ReadOnly":"@Default","Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","PaddingInline","Base.Interactive.Field.PaddingInline"),
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Container","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   // Form Field の中で入力欄の下に示す地域の文。置き場所に依らず Date Field が色を持ち、エラーの文には当てない。
   attr("Message","FontSize","Base.Typography.XXSmall.FontSize"),
   attr("Region","Fill",solid("Base.Structural.Muted.Color")),
   attr("Region","FontSize","Base.Typography.XXSmall.FontSize")
  ]},
  Date:{extends:[{from:'Frame.Base',reason:'部品の枠に共通の属性'},{from:'Text.BodyLarge',parts:['Text'],reason:'入力の文字の書式は、大きめの本文の標準に従う'}]},
  DateTime:{extends:{from:'Date',parts:['Container','Text','@Frame.Base'],reason:'枠と文字の属性は Date と同じ'}}
 },
 // Form Field の中では、名前・説明・エラーを Form Field が示し、入力欄と地域の文だけを置く。カレンダーと入力の形式は、ブラウザーの標準に任せる。
 composition:{group:[
  {part:'Container',of:'@Region',root:true,when:not('inField'),appearance:{Direction:'Vertical',MinWidth:0,Gap:style('Container.Gap')},children:[
   {part:'Name',of:'@Region',props:{role:'Label',names:'Entry'},children:[
    {part:'Label',of:'Text.BodyMedium',children:[{value:bind('named')},{part:'RequiredMark',of:'@Text',when:bind('required'),props:{decorative:true},children:[{value:str('Standard.State.RequiredMark')}]}]}
   ]},
   {part:'Input',id:'Entry',of:'@Input',props:{role:choose(equals('variant','Date'),'Date','DateTime'),value:bind('value'),onEdit:event('onChange'),min:bind('min'),max:bind('max'),required:bind('required'),readOnly:bind('readOnly'),disabled:bind('disabled'),invalid:any('invalid',present('error')),describedBy:choose(present('error'),'Message')},appearance:{...face}},
   {part:'Message',of:'@Text',when:present('error'),props:{role:'Alert'},children:[{value:bind('error')}]}
  ]},
  {group:[
   {part:'Input',of:'@Input',root:true,props:{role:choose(equals('variant','Date'),'Date','DateTime'),value:bind('value'),onEdit:event('onChange'),min:bind('min'),max:bind('max'),required:bind('required'),readOnly:bind('readOnly'),disabled:bind('disabled'),invalid:any('invalid',present('error')),describedBy:choose(present('region'),'Region')},appearance:{...face}},
   {part:'Region',of:'@Text',when:present('region'),children:[{value:bind('region')}]}
  ],when:bind('inField')}
 ]},
 contrast:[
  {front:['Message','Region'],outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
