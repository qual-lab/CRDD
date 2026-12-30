import {attr,bind,choose,not,present,style,solid,type Definition} from '@crdd/design'
/** 折り返す横の並び。 */
const row={Direction:'Horizontal',Align:'Center',Wrap:true} as const
export default {
 kind:'Components',owner:'PageHeader',
 properties:{
  title:{type:'slot',note:'画面名'},
  heading:{type:'boolean',default:false,note:'画面名を、画面の見出し（h1）にするか'},
  narrow:{type:'boolean',default:false,note:'狭い幅で見せるか。どの幅を狭いとするかは利用側が決めて渡す'},
  views:'slot?',
  actions:'slot?'
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Header","MinHeight","Value.60px"),
   attr("Header","PaddingBlock","Value.0"),
   // 狭い幅では上下に余白を取る。広い幅の値とは別に指定する。
   attr("NarrowHeader","PaddingBlock","Base.Spacing.L3.Size"),
   // 領域どうしの間隔と、折り返したときの行の間隔。
   attr("Header","Gap","Base.Interactive.Control.Gap"),
   attr("Header","RowGap","Base.Interactive.Control.Gap"),
   // 表示の切替の置き方。Below は右側の操作の後の行を幅いっぱいに使う。
   attr("Views","Placement","Value.Inline"),
   // タイトルの文字の大きさ。狭い幅では本文の大きさへ詰める。
   attr("Title","Fill",solid("Base.Structural.Strong.Color")),
   attr("Title","FontSize","Value.18px"),
   attr("Title","MarginInline","Base.Interactive.Control.Gap",{side:"InlineEnd"}),
   // 画面の見出し（heading）の行の基準の大きさと、右隣との間。中に置く文字の大きさは Text が決める。
   attr("Heading","Fill",solid("Base.Structural.Strong.Color")),
   attr("Heading","FontSize","Base.Typography.XLarge.FontSize"),
   attr("Heading","MarginInline","Base.Structural.Frame.PaddingInline",{side:"InlineEnd"}),
   // 右側の操作どうしの間隔。
   attr("Actions","Gap","Base.Interactive.Control.Gap"),
   attr("NarrowTitle","FontSize","Base.Typography.Body.FontSize")
  ]}
 },
 // タイトル・表示の切替・右側の操作の三つの領域。幅が足りないときは折り返し、操作は行の末尾にそろえる。各領域の中身と並び順は利用側が組む。
 composition:{part:'Header',of:'@Region',appearance:choose('narrow',{...row,HeightMode:'Hug',PaddingBlock:style('NarrowHeader.PaddingBlock')},{...row,HeightMode:'Hug'}),children:[
  {part:'Title',of:'@Region',when:not('heading'),appearance:{Text:{Fill:style('Title.Fill'),FontSize:choose('narrow',style('NarrowTitle.FontSize'),style('Title.FontSize'))}},children:[{value:bind('title')}]},
  // 見出しの文字の大きさは中に置く文字が決め、ここでは行の高さの基準と、右隣との間だけを決める。
  {part:'Heading',of:'@Region',when:bind('heading'),props:{role:'Heading1'},appearance:{Text:{Fill:style('Heading.Fill'),FontSize:choose('narrow',style('Title.FontSize'),style('Heading.FontSize'))}},children:[{value:bind('title')}]},
  {part:'Views',of:'@Region',when:present('views'),props:{keepClear:true},children:[{value:bind('views')}]},
  {group:[
   {part:'Spacer',of:'@Region',appearance:{WidthMode:'Fill'}},
   {part:'Actions',of:'@Region',props:{keepClear:true},appearance:row,children:[{value:bind('actions')}]}
  ],when:present('actions')}
 ]}
} satisfies Definition
