import {all,attr,bind,choose,type Definition,not,present,solid,str} from '@crdd/design'
export default {
 kind:'Components',owner:'FormField',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  description:'text?',
  error:'text?',
  required:{type:'boolean',default:false},
  disabled:{type:'boolean',default:false},
  children:{type:'slot',count:1,properties:{required:'boolean',disabled:'boolean',invalid:'boolean'}},
  invalid:{get:all(present('error'),not('disabled'))}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Label","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Description","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Description.Text','LineHeight','Base.Typography.Small.LineHeight'),
   attr('Message.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 // 名前・必須・補足・エラーを一度ずつ示す。エラーは利用側が検証した後だけ渡す（未操作の空欄に初期エラーを出さない）。
 composition:{part:'Container',of:'@Region',props:{role:'Field',labelledBy:'Name',describedBy:[choose(present('description'),'Description'),choose('invalid','Message')]},children:[
  {part:'Name',of:'@Region',props:{role:'Label',names:'Container'},children:[{part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')},{part:'Required',of:'@Text',when:bind('required'),props:{decorative:true},children:[{value:str('Standard.State.RequiredMark')}]}]}]},
  {slot:'children',id:'Input',props:{required:bind('required'),disabled:bind('disabled'),invalid:bind('invalid')}},
  {part:'Description',of:'Text.BodySmall',when:present('description'),children:[{value:bind('description')}]},
  {part:'Message',of:'Text.BodySmall',when:bind('invalid'),props:{role:'Alert'},children:[{value:bind('error')}]}
 ]}
} satisfies Definition
