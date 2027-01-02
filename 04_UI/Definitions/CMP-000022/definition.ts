import {attr,bind,choose,type Definition,event,solid,style} from '@crdd/design'
export default {
 kind:'Components',owner:'TextArea',
 // 公開入力。Web の型と照合する。
 properties:{
  placeholder:'text?',
  readOnly:'boolean?',
  rows:{type:'number',default:3,note:'見える行の数'},
  label:'text',
  code:{type:'boolean?',note:'桁をそろえて読む文字（設定の JSON など）を書く'},
  value:'text',
  required:'boolean?',
  disabled:'boolean?',
  invalid:{type:'boolean?',note:'値に誤りがあるか。枠の色と読み上げの両方に示す'}
 },
 events:{
  onChange:{args:['text']}
 },
 styles:{
  Primary:{extends:[{from:'Frame.Base',reason:'部品の枠に共通の属性'},{from:'Text.BodyLarge',parts:['Text'],reason:'入力の文字の書式は、本文の標準に従う'}],tokens:[
   attr("Background","Fill","Base.Interactive.Field.Fill"),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"ReadOnly":"@Default","Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","PaddingInline","Base.Interactive.Field.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Container","MinHeight","Value.64px"),
   // 記入例は、入力した値と読み分けられる補足の色で示す。
   attr("Hint","Fill",solid("Base.Structural.Secondary.Color"),{role:"Text"}),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   // 設定の JSON など、桁をそろえて読む文字の書式。
   attr("Code","FontFamily","Base.Typography.Mono.FontFamily"),
   attr("Code","FontSize","Base.Typography.XSmall.FontSize"),
   attr("Code","FontWeight","Base.Typography.Regular.FontWeight"),
   attr("Code","LineHeight","Base.Typography.XSmall.LineHeight"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]}
 },
 composition:{part:'Input',of:'@Input',
  props:{role:'Multiline',label:bind('label'),value:bind('value'),onEdit:event('onChange'),rows:bind('rows'),placeholder:bind('placeholder'),required:bind('required'),disabled:bind('disabled'),readOnly:bind('readOnly'),invalid:bind('invalid')},
  appearance:choose('code',{WidthMode:'Fill',FontFamily:style('Code.FontFamily'),FontSize:style('Code.FontSize'),FontWeight:style('Code.FontWeight'),LineHeight:style('Code.LineHeight')},{WidthMode:'Fill'})
 }
} satisfies Definition
