import type {TimelineMethods as Methods,TimelineScope as Scope} from '@ui/Standard/Timeline'
import {any,attr,bind,call,choose,type Definition,equals,event,not,present,raised,solid,str,style,type Value} from '@crdd/design'
const dayMs=86400000
type Item=Scope['items'][number]
/** 日付の書き方は、ロケールに任せる。日付は UTC の日数（Date.UTC(...)/86400000）。 */
const written=(locale:string,o:Intl.DateTimeFormatOptions)=>{const f=new Intl.DateTimeFormat(locale,{...o,timeZone:'UTC'});return (d:number)=>f.format(d*dayMs)}
const monthDay=(locale:string)=>written(locale,{month:'numeric',day:'numeric'})
/** すべての項目を、子まで並べる。 */
const flat=(list:readonly Item[]):readonly Item[]=>list.flatMap(n=>[n,...flat(n.children??[])])
/** 0 が月曜の曜日。1970-01-01 は木曜。 */
const weekdayOf=(d:number)=>(((d+3)%7)+7)%7
/** 名称の領域の幅。枠の幅に対する割合で、広い枠では増やさない。 */
const ratios:Readonly<Record<Scope['ratio'],number>>={Small:.39,Medium:.48,Large:.57}
const px=(path:string)=>({value:bind(path),unit:'px'}) as const
const percent=(path:string)=>({value:bind(path),unit:'%'}) as const
const cover={Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0} as const
const whole=equals('unit','all')
const kindIs=(kind:string)=>equals('mark.kind',kind)
const named=(kind:string,id:Value)=>choose(present('kinds'),bind('kinds.'+kind),id)
const window=[bind('from'),bind('to')]
export default {
 // Tree を時間の軸へ広げる。行は Tree と同じ可視行で、名称の領域（Tree Item の Timeline）と時間の領域が同じ ID・高さ・順序で並ぶ。
 // 日・週・全期間、今日、前後の移動、名称の幅（小・中・大）、すべて展開を持つ。見出しは縦に移動しても上に残し、名称は横に移動しても左に残す。
 // 期間は Timeline Bar、期限は Timeline Marker の Primary、節目は Milestone。日付の範囲は既定でデータと今日から決める。
 kind:'Components',owner:'Timeline',
 types:{
  TimelineItem:{id:'text',label:'text',start:'number|empty?',end:'number|empty?',milestone:'boolean?',children:'TimelineItem[]?'},
  TimelineUnit:['day','week','all'],
  NameRatio:['Small','Medium','Large'],
  Kinds:{span:'text',due:'text',milestone:'text'},
  // 日付から決まる、行の時間の領域の表示。位置は、時間の領域に対する割合。
  ScheduleMark:{id:'text',kind:'text',start:'number',end:'number',startText:'text',endText:'text'},
  DateTick:{id:'number',at:'number',size:'number',today:'boolean',label:'text',day:'text'}
 },
 properties:{
  expanded:'text[]?',
  defaultExpanded:'text[]?',
  label:'text',
  items:{type:'TimelineItem[]',note:'日付は UTC の日数（Date.UTC(...)/86400000）。start と end があれば期間、end だけなら期限、milestone は節目、end がなければ未設定'},
  selected:'text|empty?',
  render:{type:'slot',properties:{row:'Tree.VisibleRow'}},
  today:'number',
  range:{type:'number[]?',note:'表示する最初と最後の日。省くと、今日とすべての日付から決める'},
  unset:{type:'text',default:str('Standard.State.Unset')},
  empty:'slot?',
  kinds:{type:'Kinds?',note:'棒・印の読み上げの種類の名前'},
  initialUnit:{type:'TimelineUnit?',note:'最初に表示する単位。以後は利用者が切り替える'},
  locale:{type:'text',condition:'Locale'},
  unit:{type:'TimelineUnit',state:true,initial:({initialUnit}:Pick<Scope,'initialUnit'>)=>initialUnit??'day'},
  ratio:{type:'NameRatio',state:true,default:'Medium'},
  own:{type:'text[]',state:true,initial:({defaultExpanded}:Pick<Scope,'defaultExpanded'>)=>defaultExpanded??[],note:'利用側が expanded を渡さない間の、開いている枝'},
  width:{type:'number',state:true,default:0,note:'送る領域の内側の幅'},
  across:{type:'number',state:true,default:0,note:'横に送った量'},
  down:{type:'number',state:true,default:0,note:'縦に送った量'},
  open:{type:'text[]',get:({expanded,own}:Scope)=>expanded??own},
  canExpand:{type:'boolean',get:({items,open}:Scope)=>flat(items).some(n=>n.children?.length&&!open.includes(n.id))},
  // 今日とすべての日付の、最小の4日前から、最大の翌日（今日からは8日）まで。right は最後の日の翌日。
  bounds:{type:'number[]',get:({items,range,today}:Scope)=>{
   if(range)return [range[0]??today,(range[1]??today)+1]
   const dates=flat(items).flatMap(n=>[n.start,n.end]).filter(d=>typeof d==='number')
   return [Math.min(today,...dates)-4,Math.max(today+8,...dates.map(d=>d+1))]
  }},
  left:{type:'number',get:({bounds}:Scope)=>bounds[0]??0},
  days:{type:'number',get:({bounds}:Scope)=>(bounds[1]??0)-(bounds[0]??0)},
  nameWidth:{type:'number',get:({width,ratio}:Scope)=>Math.round(Math.min(width*.65,ratios[ratio]*Math.min(width,720)))},
  area:{type:'number',get:({width,nameWidth}:Scope)=>Math.max(0,width-nameWidth)},
  // 一日の幅。全期間は領域に収め、日は最小の幅を守って10日まで並べる。
  tick:{type:'number',get:({unit,area,days,styles}:Scope)=>unit==='all'?area/days:unit==='week'?styles.WeekDay.Width:area/Math.max(1,Math.min(10,Math.floor(area/styles.Tick.MinWidth)))},
  shown:{type:'number',get:({area,tick}:Scope)=>Math.max(1,Math.floor(area/Math.max(1,tick)))},
  breadth:{type:'number',get:({nameWidth,days,tick}:Scope)=>nameWidth+days*tick},
  from:{type:'number',get:({unit,across,days,tick}:Scope)=>unit==='all'||!tick?0:across/(tick*days)},
  to:{type:'number',get:({unit,from,area,days,tick}:Scope)=>unit==='all'||!tick?1:Math.min(1,from+area/(tick*days))},
  first:{type:'number',get:({left,from,days}:Scope)=>left+Math.round(from*days)},
  last:{type:'number',get:({left,to,days}:Scope)=>Math.min(left+days-1,left+Math.round(to*days)-1)},
  period:{type:'text',get:({locale,first,last}:Scope)=>`${monthDay(locale)(first)} – ${monthDay(locale)(last)}`},
  reach:{type:'text',get:({locale,left,days}:Scope)=>`${monthDay(locale)(left)} – ${monthDay(locale)(left+days-1)}`},
  todayText:{type:'text',get:({locale,today}:Scope)=>written(locale,{day:'numeric'})(today)},
  todayAt:{type:'number?',get:({today,left,days}:Scope)=>today>=left&&today<left+days?(today-left+.5)/days*100:undefined},
  // 見出しの月は見えている期間の月。全期間は表示範囲全体の月。
  month:{get:({locale,unit,left,days,first,last}:Scope)=>{
   const [p,r]=unit==='all'?[left,left+days-1]:[first,last],both=written(locale,{year:'numeric',month:'long'}),year=written(locale,{year:'numeric'}),name=written(locale,{month:'long'})
   return both(p)===both(r)?both(p):year(p)===year(r)?str('Standard.Timeline.MonthsWithinYear',{year:year(p),start:name(p),end:name(r)}):`${both(p)} – ${both(r)}`
  },type:'str|text'},
  ticks:{type:'DateTick[]',get:({locale,unit,left,days,today}:Scope)=>{
   if(unit==='all')return []
   const md=monthDay(locale),weekday=written(locale,{weekday:'short'}),out:{id:number;at:number;size:number;today:boolean;label:string;day:string}[]=[]
   for(let i=0;i<days;){
    const d=left+i,size=unit==='week'?Math.min(7-weekdayOf(d),days-i):1
    out.push({id:d,at:i/days*100,size:size/days*100,today:d===today,label:unit==='week'?`${md(d)} – ${md(d+size-1)}`:weekday(d),day:unit==='week'?'':String(new Date(d*dayMs).getUTCDate())})
    i+=size
   }
   return out
  }},
  marks:{type:'ScheduleMark[]',get:({locale,items,left,days}:Scope)=>{
   const md=monthDay(locale),at=(d:number)=>(d-left+.5)/days
   return flat(items).map(({id,start,end,milestone})=>{
    if(typeof end!=='number')return {id,kind:'Unset',start:0,end:0,startText:'',endText:''}
    const span=typeof start==='number'&&!milestone&&end>=start?start:undefined
    return {id,kind:milestone?'Milestone':span===undefined?'Due':'Span',start:at(span??end),end:at(end),startText:md(span??end),endText:md(end)}
   })
  }},
  // 時間の領域に敷く線と面。横の一単位を一日とする。
  view:{type:'number[]',get:({days}:Scope)=>[0,0,days,1]},
  dayLines:{type:'text',get:({days}:Scope)=>Array.from({length:days},(_,i)=>`M${i} 0V1`).join('')},
  weekLines:{type:'text',get:({left,days}:Scope)=>Array.from({length:days},(_,i)=>weekdayOf(left+i)?'':`M${i} 0V1`).join('')},
  weekends:{type:'text',get:({left,days}:Scope)=>Array.from({length:days},(_,i)=>weekdayOf(left+i)>4?`M${i} 0H${i+1}V1H${i}Z`:'').join('')},
  // 幅・単位・名称の幅のどれかが替わったら、今日の見える位置へ送り直す。
  start:{type:'number',get:({from}:Scope)=>from*100,note:'見えている範囲の始め（％）'},
  fitting:{type:'text',get:({width,unit,ratio}:Scope)=>[width,unit,ratio].join()}
 },
 events:{
  onExpandedChange:{optional:true,args:['text[]']},
  onSelect:{args:['text']}
 },
 methods:{
  focus:{public:true,note:'焦点の行へ焦点を移す',run:({children}:Methods)=>children.Rows.focus()},
  fold:{args:['text[]'],run:({expanded,setOwn,onExpandedChange}:Methods,ids:readonly string[])=>{if(!expanded)setOwn(ids);onExpandedChange?.(ids)}},
  sized:{args:['number'],run:({setWidth}:Methods,width:number)=>setWidth(width)},
  scrolled:{args:['number','number'],run:({setAcross,setDown}:Methods,x:number,y:number)=>{setAcross(x);setDown(y)}},
  // 送れる範囲に収める。描画が同じ値を先に使えるよう、送る前に覚える。
  shift:{args:['number'],run:({days,tick,area,down,setAcross,children}:Methods,x:number)=>{
   const to=Math.max(0,Math.min(x,days*tick-area));setAcross(to);children.Scroll.scrollTo(to,down)
  }},
  fit:{run:({width,unit,today,left,shown,tick,shift}:Methods)=>{if(width)shift(unit==='all'?0:(today-left-Math.min(7,Math.floor(shown*.75)))*tick)}},
  // 全期間からは単位を戻すだけにし、移動は単位の変更の後に行う（古い目盛りで上書きしない）。
  toToday:{run:({unit,setUnit,fit}:Methods)=>{if(unit==='all')setUnit('day');else fit()}},
  showWhole:{args:['boolean'],run:({setUnit}:Methods,on:boolean)=>setUnit(on?'all':'day')},
  step:{args:['number'],run:({unit,across,tick,shift}:Methods,n:number)=>shift(across+n*(unit==='week'?7:1)*tick)},
  chooseUnit:{args:['text'],run:({setUnit}:Methods,id:string)=>setUnit(id==='week'?'week':'day')},
  chooseRatio:{args:['text'],run:({setRatio}:Methods,id:string)=>setRatio(id==='Small'||id==='Large'?id:'Medium')}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Tools","Gap","Base.Interactive.Control.Gap"),
   attr("Tools","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Axis","MinHeight","Value.46px"),
   // 見出しは上と左に残るため、半透明の Raised を不透明な Canvas に重ねて下の行や日付を透かさない。
   attr("Axis","Fill",solid("Base.Structural.Raised.Color")),
   attr("AxisBase","Fill",solid("Base.Structural.Canvas.Color")),
   attr("TickLabel","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Divider","Fill",solid("Base.Structural.Divider.Color"),{side:"BlockEnd"}),
   attr("Corner","Fill",solid("Base.Structural.Outline.Color"),{role:"Line",side:"InlineEnd"}),
   attr("Corner","Width","Base.Structural.Divider.Width",{role:"Line",side:"InlineEnd"}),
   attr("Today","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"}),
   attr("DayNumber","Fill",solid("Base.Structural.Foreground.Color")),
   attr("PeriodText","Fill",solid("Base.Structural.Secondary.Color")),
   attr("TodayText","Fill",solid("Base.Accent.OnAccent.Color")),
   attr("TodayLine","Fill","Value.Theme",{side:"InlineStart"}),
   attr("TodayLine","Style","Value.Dashed",{side:"InlineStart"}),
   attr("TodayLine","Width","Base.Structural.Divider.Width",{side:"InlineStart"}),
   attr("GridLine","Fill",solid("Base.Structural.Divider.Color")),
   attr("Weekend","Fill",solid("Opacity(Base.Structural.Secondary.Color,10%)")),
   attr("WeekLine","Fill",solid("Base.Structural.Outline.Color")),
   attr("GridLine","Width","Base.Structural.Divider.Width"),
   attr("WeekLine","Width","Base.Structural.Divider.Width",{side:"InlineStart"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{side:"BlockEnd"}),
   attr("UnsetText","Fill",solid("Base.Structural.Secondary.Color")),
   // 週の表示の1日の幅と、日の目盛りの最小幅。部品は描画の前にこの値を読んで目盛りを計算する。
   attr("WeekDay","Width","Value.18px"),
   attr("Tick","MinWidth","Value.24px"),
   attr("Period","Gap","Base.Spacing.L2.Size"),
   attr("Corner","Gap","Base.Spacing.L2.Size"),
   attr("Corner","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Month","ColumnGap","Base.Spacing.L4.Size"),
   attr("Date","LineHeight","Value.1.2"),
   attr("WeekDate","PaddingInline","Base.Spacing.L2.Size"),
   attr("All","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Unset","PaddingInline","Base.Spacing.L3.Size"),
   attr('Month.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
   attr('DayLabel.Text','FontWeight','Base.Typography.Semibold.FontWeight')
  ]}
 },
 composition:{part:'Container',of:'@Region',appearance:{MaxHeight:{value:100,unit:'%'}},children:[
  {part:'Tools',of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Center'},children:[
   {part:'Disclosure',of:'ExpansionControl.Primary',props:{label:str('Standard.Timeline.Hierarchy'),onExpand:call('Rows.expandAll'),onCollapse:call('Rows.collapseAll'),canExpand:bind('canExpand'),canCollapse:present('open')}},
   {part:'TodayButton',of:'Button.Secondary',props:{onClick:event('toToday')},children:[{value:str('Standard.Timeline.Today')}]},
   {part:'WholeButton',of:'Button.Toggle',props:{pressed:whole,onPressedChange:event('showWhole')},children:[{value:str('Standard.Timeline.Whole')}]},
   // 残りの幅の中央に置く。
   {part:'PeriodSpot',of:'@Region',appearance:{Direction:'Horizontal',Justify:'Center',WidthMode:'Fill',KeepContent:true},children:[
    {part:'PeriodGroup',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Hug',Gap:style('Period.Gap')},children:[
     {part:'PeriodButton',of:'IconButton.Primary',props:{label:str('Standard.Timeline.Previous'),disabled:any(whole,equals('from',0)),onClick:event('step',-1)},children:[{part:'PeriodIcon',of:'Icon.Small',props:{icon:'previous-column'}}]},
     {part:'PeriodOutput',of:'@Region',props:{role:'Status'},appearance:{Text:{Fill:style('PeriodText.Fill')}},children:[{part:'Period',of:'Text.BodyMedium',props:{lines:'Keep'},children:[{value:bind('period')}]}]},
     {part:'PeriodButton',id:'NextButton',of:'IconButton.Primary',props:{label:str('Standard.Timeline.Next'),disabled:any(whole,equals('to',1)),onClick:event('step',1)},children:[{part:'PeriodIcon',id:'NextIcon',of:'Icon.Small',props:{icon:'next-column'}}]}
    ]}
   ]},
   {part:'Unit',of:'SegmentedControl.Primary',props:{label:str('Standard.Timeline.Unit'),value:choose(equals('unit','week'),'week','day'),onChange:event('chooseUnit'),options:[{id:'day',label:str('Standard.Timeline.UnitDay')},{id:'week',label:str('Standard.Timeline.UnitWeek')}]}}
  ]},
  {part:'Scroll',of:'@Region',props:{tabStop:false,onMeasure:event('sized',raised(0)),onScroll:event('scrolled'),watch:bind('fitting'),onSettled:event('fit')},appearance:{Scroll:'Both',HeightMode:'Fill'},children:[
   {part:'Canvas',of:'@Region',appearance:{Tracks:['Fill'],MinWidth:px('breadth')},children:[
    {part:'Ground',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:px('nameWidth'),Right:0,Top:0,Bottom:0,Overflow:'Clip'},children:[
     {group:[
      {part:'Weekends',of:'@Shape',props:{view:bind('view'),stretch:true},appearance:cover,children:[{part:'Weekend',of:'@Shape',props:{role:'Path',path:bind('weekends')}}]},
      // 線は、日の境の右側に置く。
      {part:'Lines',of:'@Shape',props:{view:bind('view'),stretch:true},appearance:{...cover,TranslateX:{value:.5,unit:'px'}},children:[
       {part:'GridLine',of:'@Shape',props:{role:'Path',path:bind('dayLines'),flat:true},appearance:{Border:{Fill:style('GridLine.Fill'),Width:style('GridLine.Width')}}},
       {part:'WeekBoundary',of:'@Shape',props:{role:'Path',path:bind('weekLines'),flat:true},appearance:{Border:{Fill:style('WeekLine.Fill'),Width:style('GridLine.Width')}}}
      ]}
     ],when:not(whole)},
     {part:'TodayLine',of:'@Region',when:present('todayAt'),appearance:{Position:'Absolute',Left:percent('todayAt'),Top:0,Bottom:0}}
    ]},
    {part:'Rows',of:'Tree.Rows',props:{label:bind('label'),items:bind('items'),selected:bind('selected'),expanded:bind('open'),onExpandedChange:event('fold'),onSelect:event('onSelect')},slots:{
     empty:[{value:bind('empty')}],
     header:[{part:'Header',of:'@Region',props:{role:'Row'},appearance:{Tracks:[px('nameWidth'),'Fill'],Align:'Stretch',Position:'Sticky',Top:0,ZIndex:3,MinHeight:style('Axis.MinHeight'),Fill:style('AxisBase.Fill'),Text:{Fill:style('TickLabel.Fill')},BlockEnd:{Fill:style('Divider.Fill'),Width:style('Divider.Width')}},children:[
      {part:'Axis',of:'@Region',props:{decorative:true},appearance:{...cover,Fill:style('Axis.Fill')}},
      {part:'CornerBase',of:'@Region',props:{role:'ColumnHeader'},appearance:{Direction:'Horizontal',Position:'Sticky',Left:0,ZIndex:1,Fill:style('AxisBase.Fill')},children:[
       {part:'Corner',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Justify:'SpaceBetween',WidthMode:'Fill',HeightMode:'Fill',Fill:style('Axis.Fill')},children:[
        {part:'MonthSpot',of:'@Region',appearance:{Direction:'Horizontal',WidthMode:'Fill',Wrap:true,Align:'Center',ColumnGap:style('Month.ColumnGap')},children:[
         {part:'Month',of:'Text.BodySmall',children:[{value:bind('month')}]},
         {part:'TodayLabel',of:'Text.BodySmall',when:present('todayAt'),children:[{value:str('Standard.Timeline.TodayDate',{date:bind('todayText')})}]}
        ]},
        {part:'NameWidth',of:'SegmentedControl.Compact',appearance:{Container:{WidthMode:'Hug'}},props:{label:str('Standard.Timeline.NameWidth'),value:bind('ratio'),onChange:event('chooseRatio'),options:[{id:'Small',label:str('Standard.Timeline.NameNarrow')},{id:'Medium',label:str('Standard.Timeline.NameMedium')},{id:'Large',label:str('Standard.Timeline.NameWide')}]}}
       ]}
      ]},
      {part:'Dates',of:'@Region',props:{role:'ColumnHeader',label:bind('reach')},children:[
       {part:'All',of:'@Region',when:whole,appearance:{Direction:'Horizontal',Align:'Center',HeightMode:'Fill'},children:[{part:'WholeLabel',of:'Text.BodySmall',children:[{value:str('Standard.Timeline.Whole')}]}]},
       {group:[
        {part:'Day',of:'@Region',when:not(equals('unit','week')),props:{current:choose('date.today','date')},appearance:{Position:'Absolute',Left:percent('date.at'),Width:percent('date.size'),Top:0,Bottom:0,Align:'Center',Justify:'Center',Fill:choose('date.today',style('Today.Fill')),Text:{Fill:choose('date.today',style('TodayText.Fill')),LineHeight:style('Date.LineHeight')}},children:[
         {part:'DateLabel',of:'Text.BodySmall',children:[{value:bind('date.label')}]},
         {part:'DayNumber',of:'@Region',appearance:{Text:{Fill:choose('date.today',style('TodayText.Fill'),style('DayNumber.Fill'))}},children:[{part:'DayLabel',of:'Text.BodySmall',children:[{value:bind('date.day')}]}]}
        ]},
        {part:'Week',of:'@Region',when:equals('unit','week'),props:{current:choose('date.today','date')},appearance:{Position:'Absolute',Left:percent('date.at'),Width:percent('date.size'),Top:0,Bottom:0,Align:'Start',Justify:'Center',PaddingInline:style('WeekDate.PaddingInline'),Fill:choose('date.today',style('Today.Fill')),Text:{Fill:choose('date.today',style('TodayText.Fill')),LineHeight:style('Date.LineHeight')},InlineStart:{Fill:'Current',Width:style('WeekLine.Width')}},children:[
         {part:'DateLabel',id:'WeekLabel',of:'Text.BodySmall',children:[{value:bind('date.label')}]}
        ]}
       ],each:{of:bind('ticks'),as:'date',key:bind('date.id')}}
      ]}
     ]}],
     line:[{part:'Row',of:'TreeItem.Timeline',props:{row:bind('row'),nameWidth:bind('nameWidth'),selected:bind('chosen'),focused:bind('focused'),contains:bind('contains'),onSelect:event('select'),onToggle:event('toggle'),onMove:event('move')},slots:{
      children:[{slot:'render',id:'Name',props:{row:bind('row')}}],
      // 日付がない作業には偽の印を描かず、未設定の文字を出す。
      schedule:[{group:[
       {part:'Bar',of:'TimelineBar.Primary',when:kindIs('Span'),props:{start:bind('mark.start'),end:bind('mark.end'),window,startText:bind('mark.startText'),endText:bind('mark.endText'),label:named('span',str('Standard.Timeline.Kind.Span'))}},
       {part:'Marker',of:'TimelineMarker.Primary',when:kindIs('Due'),props:{at:bind('mark.end'),window,dateText:bind('mark.endText'),label:named('due',str('Standard.Timeline.Kind.Due'))}},
       {part:'MilestoneMarker',of:'TimelineMarker.Milestone',when:kindIs('Milestone'),props:{at:bind('mark.end'),window,dateText:bind('mark.endText'),label:named('milestone',str('Standard.Timeline.Kind.Milestone'))}},
       {part:'UnsetSpot',of:'@Region',when:kindIs('Unset'),appearance:{Position:'Absolute',Anchor:'Left',X:percent('start'),PaddingInline:style('Unset.PaddingInline'),Text:{Fill:style('UnsetText.Fill')}},children:[{part:'Unset',of:'Text.BodySmall',props:{lines:'Keep'},children:[{value:bind('unset')}]}]}
      ],each:{of:bind('marks'),as:'mark',key:bind('mark.id'),only:bind('row.id')}}]
     }}]
    }}
   ]}
  ]}
 ]},
 contrast:[
  {front:'TodayText',back:'Today'}
 ]
} satisfies Definition
