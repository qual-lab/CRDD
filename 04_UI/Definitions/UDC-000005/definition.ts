import {attr,bind,choose,equals,not,present,style,type Definition,solid} from '@crdd/design'
// Primary／Grid／Timeline は自身の Variant。置き場所の Tree Item・Tree Grid の要素は参照しない。
// 共通の値は Primary に置き、Grid・Timeline は別名で参照する。Grid だけの値（名称と Identifier の間、Identifier の行の高さ）は Grid にだけ置く。
/** 時間の軸の行は高さが決まっているため、名称を一行に収める。 */
const lines=choose(equals('variant','Timeline'),'One','Anywhere')
export default {
 kind:'Components',owner:'WorkTreeItem',
 types:{WorkStatus:{label:'text',tone:'Badge.BadgeTone'},WorkLevel:['Milestone','Objective','Task']},
 properties:{
  name:'text',
  identifier:'text',
  prefix:{type:'text?',note:'絞り込みで親が見えないときの親の表示（例：親の Identifier）'},
  status:{type:'WorkStatus?',note:'Grid では状態を列に置くため渡さない'},
  supplement:'slot?',
  level:{type:'WorkLevel',default:'Task',note:'階層の段。Milestone は名称を強く、Task は標準。表示の差だけで、業務の判定は持たない'}
 },
 styles:{
  'Primary, Grid, Timeline':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Meta","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Name","Fill",solid("Base.Structural.Strong.Color")),
   attr("Meta","ColumnGap","Base.Spacing.L3.Size"),
   attr('TaskName.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('Name.Text','FontWeight','Base.Typography.Semibold.FontWeight')
  ]},
  Grid:{tokens:[
   // 列を持つ行（Grid）では、選定版と同じく名称と Identifier の間を空け、Identifier の行の高さを確保する。
   // 書体（MonoSmall）の共通の行の高さは変えず、この部品の中だけで持つ。
   attr("Container","RowGap","Value.1px"),
   attr("Meta","MinHeight","Value.21px")
  ]}
 },
 // 名称の強い色は Milestone だけに付け、ほかの段は置いた行の文字色を受け継ぐ。
 composition:{part:'Container',of:'@Region',children:[
  {part:'TaskName',of:'Text.BodyLarge',when:equals('level','Task'),props:{lines},children:[{value:bind('name')}]},
  {part:'Heading',of:'@Region',when:not(equals('level','Task')),appearance:choose(equals('level','Milestone'),{Text:{Fill:style('Name.Fill')}}),children:[{part:'Name',of:'Text.BodyLarge',props:{lines},children:[{value:bind('name')}]}]},
  {part:'Meta',of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Baseline'},children:[
   {group:[{part:'Prefix',of:'Identifier.Primary',props:{value:bind('prefix'),essential:true}},{part:'Slash',of:'@Text',props:{decorative:true},children:[{value:'/'}]}],when:present('prefix')},
   {part:'Identifier',of:'Identifier.Primary',props:{value:bind('identifier'),essential:true}},
   {part:'Status',of:'Badge.Dot',when:present('status'),props:{tone:bind('status.tone')},children:[{value:bind('status.label')}]},
   {part:'Supplement',of:'Text.BodySmall',when:present('supplement'),children:[{value:bind('supplement')}]}
  ]}
 ]}
} satisfies Definition
