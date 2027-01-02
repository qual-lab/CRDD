import {any,attr,bind,choose,type Definition,equals,event,present,solid,str} from '@crdd/design'
import type {RadioGroupScope as Scope} from '@ui/Standard/RadioGroup'
// 項目の面・余白・無効・焦点は Radio Button が持つ。Radio Group は外枠・余白・見出しとエラーの色だけを持つ。
export default {
 kind:'Components',owner:'RadioGroup',
 types:{Choice:{id:'text',label:'text',description:'text?',disabled:'boolean?'}},
 properties:{
  label:'text',
  options:'Choice[]',
  value:'text|empty',
  description:'text?',
  error:'text?',
  disabled:'boolean?',
  // 選んでいた候補がなくなったことは、エラーとして示す。
  lost:{type:'boolean',get:({value,options}:Scope)=>value!==null&&!options.some(x=>x.id===value)},
  fault:{get:choose(present('error'),bind('error'),choose('lost',str('Standard.Selection.Lost')))}
 },
 events:{
  onChange:{args:['text']}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Surface.Radius"),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Value.8px"),
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Description","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Description.Text','LineHeight','Base.Typography.Small.LineHeight'),
   attr('Message.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'RadioGroup',labelledBy:'Label',describedBy:[choose(present('description'),'Description'),choose(present('fault'),'Message')],invalid:present('fault')},children:[
  {part:'Caption',of:'@Region',props:{role:'Caption'},children:[{part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]}]},
  {part:'Description',of:'Text.BodySmall',when:present('description'),children:[{value:bind('description')}]},
  {part:'Item',of:'RadioButton.Primary',each:{of:bind('options'),as:'option',key:bind('option.id')},props:{id:bind('option.id'),label:bind('option.label'),description:bind('option.description'),disabled:any('disabled','option.disabled'),checked:equals('value',bind('option.id')),onChange:event('onChange')}},
  {part:'Message',of:'Text.BodySmall',when:present('fault'),props:{role:'Alert'},children:[{value:bind('fault')}]}
 ]}
} satisfies Definition
