import {all,assignSeriesColors,attr,bind,choose,concat,type Definition,equals,legendOf,not,present,repeat,solid,str,style} from '@crdd/design'
// 4つの Variant に共通の属性は Primary の値を他が別名で参照する。
import type {BarChartScope as Scope,BarDatum,BarPlan} from '@ui/Standard/BarChart'
/** 目盛りの上限。1・2・5・10 の倍数へ切り上げる。 */
const nice=(max:number)=>{
 if(max<=0)return 1
 const p=10**Math.floor(Math.log10(max)),n=max/p
 return (n<=1?1:n<=2?2:n<=5?5:10)*p
}
const known=(v:number|null|undefined):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0
/** 棒の位置と長さ（枠の割合）。欠測は 0 と分けて描かない。 */
function planned(data:readonly BarDatum[],{variant,orientation,series,colors,track,unit}:Pick<Scope,'variant'|'orientation'|'series'|'colors'|'track'|'unit'>):BarPlan{
 const of=(d:BarDatum,id:string)=>{const v=d.values[id];return known(v)?v:undefined},
  total=(d:BarDatum)=>series.reduce((sum,s)=>sum+(of(d,s.id)??0),0),
  percent=variant==='PercentStacked',stacked=variant==='Stacked'||percent,
  max=percent?100:nice(Math.max(0,...data.map(d=>stacked?total(d):Math.max(0,...series.map(s=>of(d,s.id)??0))))),
  shown=variant==='Primary'?series.slice(0,1):series,named=data.some(d=>d.label)
 return {
  named,band:named?2:1,end:named?3:2,
  ticks:[0,.5,1].map(f=>({id:String(f),at:f*100,text:`${f*max}${percent?'%':unit}`})),
  rows:data.map((d,n)=>{
   const sum=total(d),rest=track&&stacked&&sum>0,only=shown.length===1&&shown[0]?of(d,shown[0].id):undefined
   let offset=0
   return {
    id:d.id,at:n+1,label:d.label||undefined,reading:d.reading,
    text:d.text??(percent?'':shown.length===1?only===undefined?'—':only+unit:sum+unit),
    // 積み上げは、区切りから溝が見えないよう、棒の先の残りだけに溝を描く。
    track:!rest&&(track||!sum&&shown.some(s=>of(d,s.id)!==undefined)),
    rest:rest?percent?100:sum/max*100:undefined,
    each:shown.map(s=>{const v=of(d,s.id);return {id:s.id,label:s.label,text:v===undefined?undefined:v+unit}}),
    bars:shown.flatMap((s,i)=>{
     const v=of(d,s.id)
     if(v===undefined)return []
     const size=percent?sum?v/sum*100:0:v/max*100,from=stacked?offset:0
     if(stacked)offset+=size
     return [{id:s.id,color:colors[i]?.color??'Current',from,size,lane:stacked?0:i*100/shown.length,wide:stacked?100:100/shown.length,parted:stacked&&size>0&&(orientation==='vertical'?shown.slice(0,i):shown.slice(i+1)).some(s=>(of(d,s.id)??0)>0)}]
    })
   }
  })
 }
}
const part=(value:string)=>({value:bind(value),unit:'%'}) as const,upright=equals('orientation','vertical'),thick={value:bind('thickness'),unit:'px'} as const
/** 区切りを空けても、系列の塗りに必ず残す割合。 */
const leastInk={value:70,unit:'%'} as const
/** 読み上げる、系列ごとの値。 */
const values=repeat({of:bind('row.each'),as:'one',key:bind('one.id')},concat(bind('one.label'),' ',choose(present('one.text'),bind('one.text'),str('Standard.State.NoValue'))))
export default {
 kind:'Components',owner:'BarChart',
 types:{
  BarOrientation:['horizontal','vertical'],
  BarSeries:{id:'text',label:'text',color:'Color?'},
  // 一つの区分（行または列）。reading は読み上げの文、text は値の文字を、計算した文の代わりに使う。
  BarDatum:{id:'text',label:'text?',values:'Amounts',reading:'text?',text:'text?'},
  // parted は、隣の系列との間に区切りを空けるか。横向きは終わりの端（後に系列があるとき）、縦向きは始まりの端（前に系列があるとき）に空ける。
  BarInk:{id:'text',color:'Color',from:'number',size:'number',lane:'number',wide:'number',parted:'boolean'},
  BarValue:{id:'text',label:'text',text:'text?'},
  BarRow:{id:'text',at:'number',label:'text?',reading:'text?',text:'text',track:'boolean',rest:'number?',bars:'BarInk[]',each:'BarValue[]'},
  BarTick:{id:'text',at:'number',text:'text'},
  // band・end は、横向きの棒と値の列。
  BarPlan:{ticks:'BarTick[]',rows:'BarRow[]',named:'boolean',band:'number',end:'number'}
 },
 properties:{
  label:'text',
  orientation:{type:'BarOrientation',default:'horizontal'},
  series:'BarSeries[]',
  domain:{type:'text[]?',note:'絞り込む前の系列の ID。絞り込んでも同じ系列の色を保つ'},
  data:{type:'BarDatum[]|empty',note:'null は取得の失敗、空は0件'},
  thin:{type:'boolean',default:false},
  track:{type:'boolean',default:false},
  axis:{type:'boolean',default:false},
  values:{type:'boolean',default:false,note:'値の文字を出すか。Primary は値、ほかは合計。PercentStacked は、区分に text を渡したときだけ出す'},
  unit:{type:'text',default:''},
  empty:'slot?',
  failure:'slot?',
  legend:{type:'slot?',properties:{colors:{type:'Legend.SeriesColor[]',note:'描いた系列の順の、名前と色'}}},
  colors:{type:'Legend.SeriesColor[]',get:({series,domain,styles}:Scope)=>legendOf(series,assignSeriesColors(styles.Series.Fill,styles.Ground.Fill,domain??series.map(s=>s.id),series,'Bar')),note:'系列の順の、名前と色。並べ替え・絞り込みで同じ系列の色を変えない'},
  thickness:{type:'number',get:({variant,orientation,thin,styles}:Scope)=>orientation==='vertical'?styles.Bar.Height:variant==='Grouped'?styles.Bar.Height*2:thin?styles.ThinBar.Height:styles.Bar.Height},
  drop:{type:'number',get:({styles}:Scope)=>-styles.Tick.Height},
  plan:{type:'BarPlan?',get:({data,variant,orientation,series,colors,track,unit}:Scope)=>data?.length?planned(data,{variant,orientation,series,colors,track,unit}):undefined}
 },
 styles:{
  'Primary, Grouped, Stacked, PercentStacked':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("ThinBar","Height","Value.7px"),
   attr("Bar","Radius","Value.2px"),
   // 自動配色の元の色と、図を置く面の色（読み分けられる明るさを決める）。系列ごとに指定した意味色には使わない。
   attr("Series","Fill",solid("Base.Data.Primary.Color"),{role:"Surface"}),
   attr("Ground","Fill",solid("Base.Structural.Canvas.Color"),{role:"Surface"}),
   attr("Track","Fill","Value.Theme"),
   attr("GridLine","Fill",solid("Base.Structural.Divider.Color"),{role:"Surface"}),
   attr("GridLine","Width","Base.Structural.Divider.Width"),
   attr("TickLabel","Fill",solid("Base.Structural.Secondary.Color")),
   attr("AxisLabel","Fill",solid("Base.Structural.Foreground.Color")),
   attr("DataLabel","Fill",solid("Base.Structural.Foreground.Color")),
   // 横向きの名前・値と棒の間、縦軸の目盛りの文字の場所、横軸の目盛りの文字の高さ、縦向きの描画の高さ。
   attr("Label","ColumnGap","Base.Spacing.L6.Size"),
   attr("Axis","Width","Value.40px"),
   attr("Tick","Height","Value.18px"),
   attr("Plot","Height","Value.160px"),
   attr("TickLabel","PaddingInline","Base.Spacing.L2.Size",{side:"InlineEnd"})
  ]},
  'Primary, Grouped':{tokens:[attr("Bar","Height","Value.9px")]},
  // 積み上げは一本の帯の中で系列を見分けるため、単独の棒より太くし、系列の間を空けて後ろの面を見せる。
  'Stacked, PercentStacked':{tokens:[
   attr("Bar","Height","Value.12px"),
   attr("Bar","Gap","Value.2px")
  ]}
 },
 // 横向きは名前・棒・値の列、縦向きは棒・値・名前の行を、全区分でそろえる。目盛りの線は棒の範囲だけに重ねる。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},appearance:{Gap:style('Container.Gap')},children:[
  {group:[{value:bind('failure')}],when:equals('data',null)},
  {group:[{value:bind('empty')}],when:all(not(equals('data',null)),not(present('data')))},
  {part:'Plot',of:'@Region',when:present('plan'),
   appearance:choose(upright,
    {Tracks:repeat({of:bind('plan.rows'),as:'row',key:bind('row.id')},'Fill'),RowTracks:['Fill','Auto','Auto'],Gap:style('Container.Gap'),Height:style('Plot.Height'),PaddingInlineStart:choose('axis',style('Axis.Width'),0)},
    {Tracks:choose('plan.named',['Auto','Fill','Auto'],['Fill','Auto']),RowGap:style('Container.Gap'),ColumnGap:style('Label.ColumnGap'),PaddingBlockEnd:choose('axis',style('Tick.Height'),0)}),children:[
   {part:'Grid',of:'@Region',when:bind('axis'),props:{decorative:true},appearance:choose(upright,{Row:1,Column:1,Span:bind('plan.rows.length')},{Row:1,RowSpan:bind('plan.rows.length'),Column:bind('plan.band')}),children:[
    {part:'GridLine',of:'@Region',each:{of:bind('plan.ticks'),as:'tick',key:bind('tick.id')},
     appearance:choose(upright,{Position:'Absolute',Left:0,Right:0,Bottom:part('tick.at'),Height:style('GridLine.Width'),Fill:style('GridLine.Fill')},{Position:'Absolute',Top:0,Bottom:0,Left:part('tick.at'),Width:style('GridLine.Width'),Fill:style('GridLine.Fill')}),children:[
     // 縦向きの目盛りの文字は線の左、横向きは線の下に、線の終わりの辺を中心として置く。
     {part:'TickSpot',of:'@Region',appearance:choose(upright,
      {Position:'Absolute',Right:{value:100,unit:'%'},Top:style('GridLine.Width'),Height:0,PaddingInlineEnd:style('TickLabel.PaddingInline'),Direction:'Horizontal',Align:'Center',Text:{Fill:style('TickLabel.Fill')}},
      {Position:'Absolute',Left:style('GridLine.Width'),Bottom:{value:bind('drop'),unit:'px'},Width:0,Direction:'Horizontal',Justify:'Center',Text:{Fill:style('TickLabel.Fill')}}),
      children:[{part:'TickLabel',of:'Text.BodySmall',props:{lines:'Keep'},children:[{value:bind('tick.text')}]}]}
    ]}
   ]},
   {part:'Row',of:'@Region',each:{of:bind('plan.rows'),as:'row',key:bind('row.id')},
    props:{role:'Picture',label:choose(present('row.reading'),bind('row.reading'),choose(present('row.label'),str('Standard.Format.LabeledValues',{label:bind('row.label'),values}),str('Standard.Format.List',{values})))},
    appearance:choose(upright,{Row:1,RowSpan:3,Column:bind('row.at'),RowTracks:'Parent',Align:'Stretch'},{Row:bind('row.at'),Span:'All',Tracks:'Parent',Align:'Center'}),children:[
    {part:'LabelSpot',of:'@Region',when:present('row.label'),appearance:choose(upright,{Row:3,Direction:'Horizontal',Justify:'Center',Text:{Fill:style('AxisLabel.Fill')}},{Column:1,Text:{Fill:style('AxisLabel.Fill')}}),children:[{part:'Label',of:'Text.BodyMedium',children:[{value:bind('row.label')}]}]},
    {part:'BandSpot',of:'@Region',appearance:choose(upright,{Row:1,Direction:'Horizontal',Justify:'Center'},{Column:bind('plan.band')}),children:[
     // 値があってすべて0の区分は、溝の指定がなくても溝を描いて、区分があることを示す。
     {part:'Band',of:'@Region',appearance:choose(upright,{Width:thick,HeightMode:'Fill',Overflow:'Clip',Radius:style('Bar.Radius'),Fill:choose('row.track',style('Track.Fill'))},{Height:thick,Overflow:'Clip',Radius:style('Bar.Radius'),Fill:choose('row.track',style('Track.Fill'))}),children:[
      {part:'Rest',of:'@Region',when:present('row.rest'),appearance:choose(upright,{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:part('row.rest'),Fill:style('Track.Fill')},{Position:'Absolute',Top:0,Bottom:0,Right:0,Left:part('row.rest'),Fill:style('Track.Fill')})},
      // 系列の場所は値の割合のまま変えず、塗りだけを端から区切りの分だけ縮める。狭い系列では塗りを残すことを優先し、区切りを細くする。
      {part:'Ink',of:'@Region',each:{of:bind('row.bars'),as:'bar',key:bind('bar.id')},appearance:choose(upright,
       {Position:'Absolute',Bottom:part('bar.from'),Height:part('bar.size'),Left:part('bar.lane'),Width:part('bar.wide')},
       {Position:'Absolute',Left:part('bar.from'),Width:part('bar.size'),Top:part('bar.lane'),Height:part('bar.wide')}),children:[
       {part:'Paint',of:'@Region',appearance:choose(upright,
        {Position:'Absolute',Left:0,Right:0,Top:0,Bottom:choose('bar.parted',style('Bar.Gap'),0),MinHeight:leastInk,Fill:bind('bar.color')},
        {Position:'Absolute',Top:0,Bottom:0,Left:0,Right:choose('bar.parted',style('Bar.Gap'),0),MinWidth:leastInk,Fill:bind('bar.color')})}
      ]}
     ]}
    ]},
    {part:'DataSpot',of:'@Region',when:bind('values'),appearance:choose(upright,{Row:2,Direction:'Horizontal',Justify:'Center',Text:{Fill:style('DataLabel.Fill')}},{Column:bind('plan.end'),Text:{Fill:style('DataLabel.Fill')}}),children:[{part:'DataLabel',of:'Text.BodySmall',props:{lines:'Keep'},children:[{value:bind('row.text')}]}]}
   ]}
  ]},
  {slot:'legend',id:'Names',when:present('data'),props:{colors:bind('colors')}}
 ]}
} satisfies Definition
