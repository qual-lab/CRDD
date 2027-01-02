import {attr,bind,choose,type Definition,equals,event,present,raised,solid,str} from '@crdd/design'
import type {CheckboxGroupMethods as Methods,CheckboxGroupScope as Scope} from '@ui/Standard/CheckboxGroup'
// 項目の面・余白・無効・焦点は Checkbox が持つ。Checkbox Group は外枠・余白・件数とエラーの色だけを持つ。
export default {
 kind:'Components',owner:'CheckboxGroup',
 types:{CheckOption:{id:'text',label:'text',disabled:'boolean?'},CheckRow:{id:'text',label:'text',disabled:'boolean',checked:'boolean'}},
 properties:{
  label:'text',
  options:'CheckOption[]',
  description:'text?',
  error:'text?',
  disabled:'boolean?',
  value:'text[]',
  rows:{type:'CheckRow[]',get:({options,value,disabled}:Scope)=>options.map(x=>({id:x.id,label:x.label,disabled:!!disabled||!!x.disabled,checked:value.includes(x.id)}))},
  selected:{type:'number',get:({rows}:Scope)=>rows.filter(x=>x.checked).length},
  fixed:{type:'number',get:({rows}:Scope)=>rows.filter(x=>x.checked&&x.disabled).length,note:'変更できない選択済みの数。件数に含め、内訳を示す'},
  total:{type:'number',get:({options}:Scope)=>options.length}
 },
 events:{
  onChange:{args:['text[]']}
 },
 methods:{
  change:{args:['text','boolean'],run:({value,onChange}:Methods,id:string,on:boolean)=>onChange(on?[...value,id]:value.filter(x=>x!==id))}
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
   attr("Count","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Count.Text','LineHeight','Base.Typography.Small.LineHeight'),
   attr('Description.Text','LineHeight','Base.Typography.Small.LineHeight'),
   attr('Message.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Fieldset',describedBy:['Count',choose(present('description'),'Description'),choose(present('error'),'Message')],invalid:present('error')},children:[
  {part:'Caption',of:'@Region',props:{role:'Caption'},children:[{part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]}]},
  {part:'Count',of:'Text.BodySmall',children:[{value:choose(equals('fixed',0),
    str('Standard.Selection.Choices',{selected:bind('selected'),total:bind('total')}),
    str('Standard.Selection.ChoicesWithFixed',{selected:bind('selected'),fixed:bind('fixed'),total:bind('total')}))}]},
  {part:'Description',of:'Text.BodySmall',when:present('description'),props:{tone:'Secondary'},children:[{value:bind('description')}]},
  {part:'Item',of:'Checkbox.Primary',omit:[{parts:['Partly'],reason:'選択肢の一つずつは、選ばれているかいないかのどちらか'}],each:{of:bind('rows'),as:'row',key:bind('row.id')},props:{label:bind('row.label'),disabled:bind('row.disabled'),checked:bind('row.checked'),onChange:event('change',bind('row.id'),raised())}},
  {part:'Message',of:'Text.BodySmall',when:present('error'),props:{role:'Alert'},children:[{value:bind('error')}]}
 ]}
} satisfies Definition
