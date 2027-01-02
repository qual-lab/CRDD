import {all,assignSeriesColors,attr,bind,choose,concat,type Definition,equals,event,legendOf,not,present,raised,repeat,solid,str,style} from '@crdd/design'
import type {LineChartMethods as Methods,LineChartScope as Scope,LinePlan,LinePoint} from '@ui/Standard/LineChart'
/** 目盛りの上限。1・2・5・10 の倍数へ切り上げる。 */
const nice=(max:number)=>{
 if(max<=0)return 1
 const p=10**Math.floor(Math.log10(max)),n=max/p
 return (n<=1?1:n<=2?2:n<=5?5:10)*p
}
const px=(value:string)=>({value:bind(value),unit:'px'}) as const
/** 目盛り・軸の線の太さと、文字を縦の中央に置く高さ。 */
const hair={value:1,unit:'px'} as const,line=16,lineBox={value:line,unit:'px'} as const
const known=(v:number|null|undefined):v is number=>typeof v==='number'&&Number.isFinite(v)
/** 図の座標。欠測（null）は 0 で結ばず線を切り、前後が欠測の1点は、線にならないため印で示す。 */
function planned(width:number,points:readonly LinePoint[],r:number,{series,colors,observed,max,unit,ticks,height}:Pick<Scope,'series'|'colors'|'observed'|'max'|'unit'|'ticks'|'height'>):LinePlan{
 const top=max??nice(Math.max(0,...points.flatMap(p=>series.map(s=>p.values[s.id]).filter(known)))),
  left=44,right=Math.max(left+40,width-64),bottom=height-24,headroom=12,last=points.length-1,
  x=(i:number)=>left+(right-left)*i/Math.max(1,last),y=(v:number)=>bottom-(bottom-headroom)*v/top,
  every=Math.max(1,Math.ceil(points.length/Math.max(2,Math.floor((right-left)/64)))),
  // 数字の高さの中央を、線の位置に合わせる（文字の枠の中央より少し下にあるため）。
  mid=(at:number)=>at-line/2-1
 return {
  dot:r*2,axis:[left,bottom,right,bottom],
  observed:observed!==undefined&&observed>=0&&observed<points.length?[x(observed),headroom,x(observed),bottom]:undefined,
  scale:Array.from({length:ticks},(_,k)=>{
   const v=top*k/(ticks-1)
   return {id:String(k),text:`${Math.round(v*10)/10}${unit}`,x:left-6,y:mid(y(v)),line:[left,y(v),right,y(v)]}
  }),
  names:points.flatMap((p,i)=>i%every&&i!==last?[]:[{id:p.x,text:p.x,x:x(i),y:mid(height-10),line:[]}]),
  lines:series.map((s,n)=>{
   const at=(i:number)=>{const v=points[i]?.values[s.id];return known(v)&&!(s.until!==undefined&&i>s.until)?v:undefined},
    seen=points.flatMap((_,i)=>{const v=at(i);return v===undefined?[]:[{i,v}]}),end=seen.at(-1),
    alone=seen.filter(({i})=>at(i-1)===undefined&&at(i+1)===undefined).map(({i})=>i)
   return {
    id:s.id,label:s.label,color:colors[n]?.color??'Current',dashed:!!s.dashed,
    path:seen.map(({i,v})=>`${at(i-1)===undefined?'M':'L'}${x(i)} ${y(v)}`).join(' '),
    // 実線は、終わりの点も示す。
    dots:seen.filter(({i})=>alone.includes(i)||!s.dashed&&i===end?.i).map(({i,v})=>({id:String(i),x:x(i)-r,y:y(v)-r})),
    end:end&&{x:x(end.i)+8,y:mid(y(end.v)),text:`${s.label} ${end.v}${unit}`,reading:`${points[end.i]?.x} ${end.v}${unit}`}
   }
  })
 }
}
export default {
 kind:'Components',owner:'LineChart',
 types:{
  // dashed は計画などの破線、until はその位置（点の何番目か）より先を描かない（実績を未来へ延ばさない）。
  LineSeries:{id:'text',label:'text',color:'Color?',dashed:'boolean?',until:'number?'},
  LinePoint:{x:'text',values:'Amounts'},
  LineMark:{id:'text',text:'text',x:'number',y:'number',line:'number[]'},
  LineDot:{id:'text',x:'number',y:'number'},
  LineEnd:{x:'number',y:'number',text:'text',reading:'text'},
  LineDrawn:{id:'text',label:'text',color:'Color',dashed:'boolean',path:'text',dots:'LineDot[]',end:'LineEnd?'},
  LinePlan:{scale:'LineMark[]',names:'LineMark[]',axis:'number[]',observed:'number[]?',dot:'number',lines:'LineDrawn[]'}
 },
 properties:{
  label:'text',
  series:'LineSeries[]',
  domain:{type:'text[]?',note:'絞り込む前の系列の ID。絞り込んでも同じ系列の色を保つ'},
  points:{type:'LinePoint[]|empty',note:'null は取得の失敗、空は0件'},
  observed:{type:'number?',note:'観測日の位置（点の何番目か）'},
  max:{type:'number?',note:'目盛りの上限。省くと値から決める'},
  unit:{type:'text',default:''},
  ticks:{type:'number',default:3},
  height:{type:'number',default:150},
  empty:'slot?',
  failure:'slot?',
  legend:{type:'slot?',properties:{colors:{type:'Legend.SeriesColor[]',note:'描いた系列の順の、名前と色'}}},
  colors:{type:'Legend.SeriesColor[]',get:({series,domain,styles}:Scope)=>legendOf(series,assignSeriesColors(styles.Series.Fill,styles.Ground.Fill,domain??series.map(s=>s.id),series,'Line')),note:'系列の順の、名前と色。並べ替え・絞り込みで同じ系列の色を変えない'},
  width:{type:'number',state:true,default:0},
  plan:{type:'LinePlan?',get:({width,points,styles,series,colors,observed,max,unit,ticks,height}:Scope)=>width>0&&points?.length?planned(width,points,styles.Point.Width,{series,colors,observed,max,unit,ticks,height}):undefined}
 },
 methods:{
  measured:{args:['number'],run:({setWidth}:Methods,to:number)=>setWidth(Math.round(to))}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 自動配色の元の色と、図を置く面の色（読み分けられる明るさを決める）。系列ごとに指定した意味色には使わない。
   attr("Series","Fill",solid("Base.Data.Primary.Color"),{role:"Surface"}),
   attr("Ground","Fill",solid("Base.Structural.Canvas.Color"),{role:"Surface"}),
   attr("Line","Width","Base.Data.LineHighlight.Width",{role:"Line"}),
   attr("DashedLine","Width","Base.Data.Line.Width",{role:"Line"}),
   attr("Point","Width","Value.4px"),
   attr("Point","Fill",solid("Base.Structural.Surface.Color"),{role:"Line"}),
   attr("GridLine","Fill",solid("Base.Structural.Divider.Color"),{role:"Line"}),
   attr("Axis","Fill",solid("Base.Structural.Divider.Color"),{role:"Line"}),
   attr("ObservedLine","Fill",solid("Base.Structural.Secondary.Color"),{role:"Line"}),
   attr("TickLabel","Fill",solid("Base.Structural.Secondary.Color")),
   attr("TickLabel","FontSize","Base.Typography.XXSmall.FontSize"),
   attr("DataLabel","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Container","Gap","Base.Spacing.L4.Size")
  ]}
 },
 // 座標は実際の幅から計算し、文字は拡大縮小しない。線は読み上げず、系列ごとの最後の値を図の名前で伝える。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},children:[
  {part:'Stage',of:'@Region',props:{onMeasure:event('measured',raised(0))},children:[
   {group:[{value:bind('failure')}],when:equals('points',null)},
   {group:[{value:bind('empty')}],when:all(not(equals('points',null)),not(present('points')))},
   {part:'Plot',of:'@Region',when:present('plan'),props:{role:'Picture',label:str('Standard.Format.LabeledValues',{label:bind('label'),values:repeat({of:bind('plan.lines'),as:'line',key:bind('line.id')},concat(bind('line.label'),' ',choose(present('line.end'),bind('line.end.reading'),str('Standard.State.NoValue'))))})},
    appearance:{Width:px('width'),Height:px('height')},children:[
     {part:'Lines',of:'@Shape',props:{view:[0,0,bind('width'),bind('height')]},appearance:{Position:'Absolute',Left:0,Top:0,Width:px('width'),Height:px('height')},children:[
      {part:'GridLine',of:'@Shape',each:{of:bind('plan.scale'),as:'mark',key:bind('mark.id')},props:{role:'Line',points:bind('mark.line'),flat:true},appearance:{Border:{Width:hair}}},
      {part:'Axis',of:'@Shape',props:{role:'Line',points:bind('plan.axis'),flat:true},appearance:{Border:{Width:hair}}},
      {part:'ObservedLine',of:'@Shape',when:present('plan.observed'),props:{role:'Line',points:bind('plan.observed'),dash:[3,3],flat:true},appearance:{Border:{Width:hair}}},
      {group:[
       {part:'Line',of:'@Shape',when:not('line.dashed'),props:{role:'Path',path:bind('line.path')},appearance:{Border:{Fill:bind('line.color')}}},
       {part:'DashedLine',of:'@Shape',when:bind('line.dashed'),props:{role:'Path',path:bind('line.path'),dash:[5,4]},appearance:{Border:{Fill:bind('line.color')}}},
       {part:'Dot',of:'@Shape',each:{of:bind('line.dots'),as:'dot',key:bind('dot.id')},props:{role:'Ellipse',x:bind('dot.x'),y:bind('dot.y'),width:bind('plan.dot'),height:bind('plan.dot')},appearance:{Fill:bind('line.color'),Border:{Width:{value:2,unit:'px'},Fill:style('Point.Fill')}}}
      ],each:{of:bind('plan.lines'),as:'line',key:bind('line.id')}}
     ]},
     {part:'ScaleSpot',of:'@Region',each:{of:bind('plan.scale'),as:'mark',key:bind('mark.id')},appearance:{Position:'Absolute',Left:0,Top:px('mark.y'),Width:px('mark.x'),Height:lineBox,Direction:'Horizontal',Align:'Center',Justify:'End'},children:[
      {part:'TickLabel',of:'@Text',props:{lines:'Keep'},appearance:{Numeric:'Tabular',FontSize:style('TickLabel.FontSize')},children:[{value:bind('mark.text')}]}]},
     {part:'PointSpot',of:'@Region',each:{of:bind('plan.names'),as:'mark',key:bind('mark.id')},appearance:{Position:'Absolute',Left:px('mark.x'),Top:px('mark.y'),Width:0,Height:lineBox,Direction:'Horizontal',Align:'Center',Justify:'Center'},children:[
      {part:'TickLabel',id:'PointLabel',of:'@Text',props:{lines:'Keep'},appearance:{Numeric:'Tabular',FontSize:style('TickLabel.FontSize')},children:[{value:bind('mark.text')}]}]},
     {group:[{part:'EndSpot',of:'@Region',when:present('line.end'),appearance:{Position:'Absolute',Left:px('line.end.x'),Top:px('line.end.y'),Height:lineBox,Direction:'Horizontal',Align:'Center'},children:[
      {part:'DataLabel',of:'@Text',props:{lines:'Keep'},appearance:{Numeric:'Tabular',FontSize:style('TickLabel.FontSize')},children:[{value:bind('line.end.text')}]}]}],each:{of:bind('plan.lines'),as:'line',key:bind('line.id')}}
    ]}
  ]},
  {slot:'legend',id:'Names',when:present('points'),props:{colors:bind('colors')}}
 ]}
} satisfies Definition
