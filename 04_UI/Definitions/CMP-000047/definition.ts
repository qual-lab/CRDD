import type {TableScope as Scope} from '@ui/Standard/Table'
import {all,attr,bind,type Definition,not,present,solid,style} from '@crdd/design'
/** 行の下の線。 */
const line={BlockEnd:{Width:{value:1,unit:'px'},Fill:style('RowDivider.Fill')}} as const
const sides={default:undefined,left:'Start',center:'Center',right:'End'} as const
/** 一つのセル。列の揃えは、見出しと本文で同じ。 */
const placed=(content:Scope['headers'][number],i:number,align:Scope['align'])=>{
 const side=align?.[i]
 return {id:String(i),content,align:side?sides[side]:undefined}
}
export default {
 kind:'Components',owner:'Table',
 // 公開入力。Web の型と照合する。
 types:{
  TableAlign:['default','left','center','right'],
  CellSide:['Start','Center','End'],
  TableCell:{id:'text',content:'slot',align:'CellSide?'},
  TableLine:{id:'text',cells:'TableCell[]'},
  Row:{id:'text',cells:'slot[]'}
 },
 properties:{
  label:'text',
  headers:'slot[]',
  rows:'Row[]',
  empty:'slot?',
  align:{type:'TableAlign[]?',note:'列ごとの文字の揃え。省いた列と default は始まりの側'},
  heads:{type:'TableCell[]',get:({headers,align}:Scope)=>headers.map((content,i)=>placed(content,i,align))},
  lines:{type:'TableLine[]',get:({rows,align}:Scope)=>rows.map(r=>({id:r.id,cells:r.cells.map((content,i)=>placed(content,i,align))}))}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Cell","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Cell","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("RowDivider","Fill",solid("Base.Structural.Divider.Color"),{side:"BlockEnd"}),
   attr("HeaderText","Fill",solid("Base.Structural.Secondary.Color")),
   attr("HeaderText","FontWeight","Base.Typography.Bold.FontWeight"),
   attr("HeaderBackground","Fill",solid("Base.Structural.Surface.Color"))
  ]}
 },
 // 行が0件のときは見出しを残し、本文の位置に利用側が渡すものを置く。列の幅は中身の幅の比で決まり、入り切らない分は横に送る。
 composition:{part:'Container',of:'@Region',props:{role:'Region',label:bind('label'),tabStop:true},appearance:{Scroll:'Both',MaxWidth:{value:100,unit:'%'}},children:[
  {part:'Grid',of:'@Region',props:{role:'Table'},appearance:{Tracks:'Content',WidthMode:'Fill'},children:[
   {part:'Head',of:'@Region',props:{role:'RowGroup'},children:[{part:'HeaderRow',of:'@Region',props:{role:'Row'},children:[
    {part:'Cell',id:'HeaderCell',of:'@Region',each:{of:bind('heads'),as:'head',key:bind('head.id')},props:{role:'ColumnHeader'},appearance:{...line,Background:{Fill:style('HeaderBackground.Fill')},Text:{Fill:style('HeaderText.Fill')},FontWeight:style('HeaderText.FontWeight'),TextAlign:bind('head.align')},children:[{value:bind('head.content')}]}
   ]}]},
   {part:'Body',of:'@Region',props:{role:'RowGroup'},children:[
    {part:'Row',of:'@Region',each:{of:bind('lines'),as:'row',key:bind('row.id')},props:{role:'Row'},children:[
     {part:'Cell',of:'@Region',each:{of:bind('row.cells'),as:'cell',key:bind('cell.id')},props:{role:'Cell'},appearance:{...line,TextAlign:bind('cell.align')},children:[{value:bind('cell.content')}]}
    ]},
    {part:'EmptyRow',of:'@Region',when:all(not(present('rows')),present('empty')),props:{role:'Row'},children:[
     {part:'Cell',id:'EmptyCell',of:'@Region',props:{role:'Cell',span:bind('headers.length')},appearance:line,children:[{value:bind('empty')}]}
    ]}
   ]}
  ]}
 ]}
} satisfies Definition
