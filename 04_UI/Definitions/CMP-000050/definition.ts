import type {TreeGridMethods as Methods,TreeGridScope as Scope} from '@ui/Standard/TreeGrid'
import {attr,bind,choose,present,type Definition,event,raised,solid,style} from '@crdd/design'
const sides={start:'Start',center:'Center',end:'End'} as const
export default {
 // Tree に列を加える。列の定義・幅・揃え・固定の見出しを持ち、行は Tree と同じ可視行。列の名前・内容は利用側が渡す（業務の列を既定で持たない）。
 kind:'Components',owner:'TreeGrid',
 // 公開入力。Web の型と照合する。
 types:{
  TreeColumnAlign:['start','center','end'],
  ColumnSide:['Start','Center','End'],
  TreeColumn:{id:'text',label:'text',width:'number?',align:'TreeColumnAlign?',hideBelow:'number?',render:{type:'slot',properties:{row:'Tree.VisibleRow'}}},
  ShownColumn:{id:'text',label:'text',width:'number?',side:'ColumnSide',render:{type:'slot',properties:{row:'Tree.VisibleRow'}}}
 },
 properties:{
  expanded:'text[]?',
  defaultExpanded:'text[]?',
  label:'text',
  items:'Tree.TreeNode[]',
  columns:{type:'TreeColumn[]',note:'先頭の列が階層（開閉と名称）を持つ。幅は論理寸法で、省くと先頭の列は残りの幅、ほかの列は折り返さない内容の幅に合わせる。長い文の列は幅を決める。hideBelow は、部品の幅がこの値より狭いときに隠す'},
  selected:'text|empty?',
  empty:'slot?',
  width:{type:'number',state:true,default:0,note:'測った幅。測る前は 0'},
  shown:{type:'ShownColumn[]',get:({columns,width}:Scope)=>columns.filter((c,i)=>!i||!(c.hideBelow&&width&&width<c.hideBelow)).map(c=>({...c,side:sides[c.align??'start']}))},
  first:{type:'ShownColumn?',get:({shown}:Scope)=>shown[0]},
  rest:{type:'ShownColumn[]',get:({shown}:Scope)=>shown.slice(1)},
  tracks:{get:({first,rest}:Scope)=>[first?.width===undefined?'Fill' as const:'Auto' as const,...rest.map(()=>'Auto' as const),...(first?.width===undefined?[]:['Fill' as const])]}
 },
 events:{
  onExpandedChange:{optional:true,args:['text[]']},
  onSelect:{args:['text']}
 },
 methods:{
  focus:{public:true,note:'焦点の行へ焦点を移す',run:({children}:Methods)=>children.Rows.focus()},
  measure:{args:['number'],run:({setWidth}:Methods,width:number)=>setWidth(width)}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 見出しは1行の行と同じ最小高にそろえる（選定版の見出し行と同じ）。
   attr("Header","MinHeight","Base.Structural.TreeRow.Height"),
   // 見出しは上に残るため、半透明の Raised を不透明な Canvas に重ねて下の行を透かさない。
   attr("Header","Fill",solid("Base.Structural.Raised.Color"),{role:"Surface"}),
   attr("HeaderBase","Fill",solid("Base.Structural.Canvas.Color"),{role:"Surface"}),
   attr("HeaderText","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Header","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Header","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Header","ColumnGap","Base.Structural.Tight.Gap"),
   attr("Divider","Fill",solid("Base.Structural.Divider.Color"),{side:"BlockEnd"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{side:"BlockEnd"})
  ]}
 },
 // 見出しとすべての行が同じ列を分け合う。決めた幅は中身が持ち、列は中身に合わせる。先頭の列の幅も決めたときは、残りを末尾に空け、面と見出しの帯を端まで描く。
 composition:{part:'Container',of:'@Region',props:{onMeasure:event('measure',raised(0))},appearance:{MaxHeight:{value:100,unit:'%'}},children:[
  {part:'Scroll',of:'@Region',props:{tabStop:false},appearance:{Scroll:'Both',HeightMode:'Fill'},children:[
   {part:'Columns',of:'@Region',appearance:{Tracks:bind('tracks')},children:[
    {part:'Rows',of:'Tree.Rows',props:{label:bind('label'),items:bind('items'),selected:bind('selected'),expanded:bind('expanded'),defaultExpanded:bind('defaultExpanded'),onExpandedChange:event('onExpandedChange'),onSelect:event('onSelect')},slots:{
     empty:[{value:bind('empty')}],
     header:[{part:'HeaderBase',of:'@Region',appearance:{Tracks:'Parent',Span:'All',Position:'Sticky',Top:0,ZIndex:2},children:[
      {part:'Header',of:'@Region',props:{role:'Row'},appearance:{Tracks:'Parent',Span:'All',Align:'Center',Text:{Fill:style('HeaderText.Fill')},BlockEnd:{Fill:style('Divider.Fill'),Width:style('Divider.Width')}},children:[
       {part:'HeaderCell',of:'@Region',each:{of:bind('shown'),as:'column',key:bind('column.id')},props:{role:'ColumnHeader'},appearance:choose(present('column.width'),{TextAlign:bind('column.side'),Width:{value:bind('column.width'),unit:'px'}},{TextAlign:bind('column.side')}),children:[{part:'ColumnLabel',of:'Text.BodySmall',children:[{value:bind('column.label')}]}]}
      ]}
     ]}],
     line:[{part:'Row',of:'TreeItem.Grid',props:{row:bind('row'),selected:bind('chosen'),focused:bind('focused'),contains:bind('contains'),nameWidth:bind('first.width'),onSelect:event('select'),onToggle:event('toggle'),onMove:event('move')},slots:{
      children:[{slot:'first.render',id:'Name',props:{row:bind('row')}}],
      cells:[{part:'Value',of:'@Text',each:{of:bind('rest'),as:'column',key:bind('column.id')},props:{lines:'Anywhere'},appearance:choose(present('column.width'),{WidthMode:'Fixed',TextAlign:bind('column.side'),Width:{value:bind('column.width'),unit:'px'}},{WidthMode:'Fill',TextAlign:bind('column.side')}),children:[{slot:'column.render',id:'Given',props:{row:bind('row')}}]}]
     }}]
    }}
   ]}
  ]}
 ]},
 contrast:[
  {front:'HeaderText',back:'Header'}
 ]
} satisfies Definition
