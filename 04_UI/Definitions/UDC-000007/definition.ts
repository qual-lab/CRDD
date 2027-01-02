import {attr,all,bind,choose,equals,not,present,style,type Definition,solid} from '@crdd/design'
import type {WorkDependencyItemProps as Props,WorkProgress} from '@ui/Workbench/WorkDependencyItem'
/** 進み具合を割合で示せるか。値がない・分母が 0 以下のときは、0% として描かない。 */
const measurable=(p:WorkProgress|undefined)=>!!p&&p.done!==null&&Number.isFinite(p.done)&&p.total>0
// 進み具合は Progress Bar をそのまま置き、棒の長さと数値の幅だけを Progress Bar の公開入力で渡す。Progress Bar の中の要素は指定しない。
export default {
 kind:'Components',owner:'WorkDependencyItem',
 types:{
  WorkProgress:{title:'text',done:'number|empty',total:'number',unit:'text?',value:'slot?',unavailable:'slot?',tone:'ProgressBar.ProgressTone?'}
 },
 properties:{
  identifier:'text',
  name:'text',
  status:'WorkTreeItem.WorkStatus?',
  count:{type:'text?',note:'件数の表示（例：4 目標、6 タスク）。進み具合を算出できるときは値が件数を兼ねるため出さず、進み具合がない・算出できないときだけ出す'},
  attention:{type:'text?',note:'判断待ちなど、利用者の対応が必要なことの印（例：判断待ち 1）。必要なときだけ渡す'},
  progress:{type:'WorkProgress?',note:'進み具合。利用側が数えて渡し、算出できないときは done に null を渡す。unit は数える単位で、値を「done / total unit」と示す'},
  level:{type:'text',of:['Milestone','Objective'],default:'Objective'},
  known:{get:({progress}:Pick<Props,'progress'>)=>measurable(progress)},
  progressText:{
   get:({progress:p}:Pick<Props,'progress'>)=>p&&(p.value??(p.unit!==undefined&&measurable(p)?p.done+' / '+p.total+' '+p.unit:undefined)),
   note:'棒の右に示す値。単位があるときだけ「done / total 単位」と書き、なければ Progress Bar の標準の書き方に任せる'
  }
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Spacing.L6.Size"),
   attr("Meta","Gap","Base.Spacing.L6.Size"),
   // 名称は幅 0 から伸び、この幅までは省略して右の並びを同じ行に保つ。
   attr("Name","MinWidth","Value.160px"),
   // 状態・進み具合の値・判断待ちの枠の幅。行をまたいで列を揃えるため、状態名（一時停止中）・値（10 / 10 タスク）・判断待ち（判断待ち 99）の最長に合わせる。
   attr("Status","MinWidth","Value.80px"),
   attr("Attention","MinWidth","Value.66px"),
   attr("Count","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Attention","Fill",solid("Base.Functional.Warning.Color")),
   attr("Name","Fill",solid("Base.Structural.Strong.Color")),
   attr('Progress.Value','MinWidth','Value.82px'),
   attr('Progress.Track','MinWidth','Value.84px'),
   attr('Name.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
   attr('Attention.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 // 状態・判断待ちの枠は、行をまたいで列が揃うよう、中身がないときも残す。
 // 名称は残りの幅で省略し、最小の幅まで縮んでも足りないときだけ、右の並びを次の行の右端へ送る。強い色は Milestone だけに付ける。
 composition:{part:'Container',of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Baseline',Justify:'End',WidthMode:'Fill',ColumnGap:style('Container.Gap')},children:[
  {part:'Identifier',of:'Identifier.Primary',props:{value:bind('identifier'),essential:true}},
  {part:'Heading',of:'@Region',appearance:choose(equals('level','Milestone'),{WidthMode:'Fill',MinWidth:style('Name.MinWidth'),Text:{Fill:style('Name.Fill')}},{WidthMode:'Fill',MinWidth:style('Name.MinWidth')}),children:[{part:'Name',of:'Text.BodyLarge',props:{lines:'One'},children:[{value:bind('name')}]}]},
  {part:'Meta',of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Baseline',ColumnGap:style('Meta.Gap')},children:[
   {part:'Status',of:'@Text',appearance:{WidthMode:'Hug'},children:[{part:'State',of:'Badge.Dot',when:present('status'),props:{tone:bind('status.tone')},children:[{value:bind('status.label')}]}]},
   {part:'ProgressColumn',of:'@Region',when:present('progress'),children:[
    {part:'Progress',of:'ProgressBar.Primary',omit:[{parts:["Title"],reason:"名称は行が示す"}],props:{
     title:bind('progress.title'),showTitle:false,done:bind('progress.done'),total:bind('progress.total'),tone:bind('progress.tone'),
     value:bind('progressText'),unavailable:bind('progress.unavailable')
    }}
   ]},
   {part:'Count',of:'Text.BodySmall',when:all(present('count'),not('known')),children:[{value:bind('count')}]},
   {part:'AttentionColumn',of:'@Region',appearance:{WidthMode:'Hug',MinWidth:style('Attention.MinWidth')},children:[{part:'Attention',of:'Text.BodySmall',children:[{value:bind('attention')}]}]}
  ]}
 ]}
} satisfies Definition
