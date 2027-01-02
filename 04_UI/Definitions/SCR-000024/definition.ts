import {all,any,bind,choose,concat,equals,event,not,present,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Destination,Item,Reason,SummaryMethods as Methods,SummaryScope as Scope,Urgency} from '@ui/Workbench/screens/SCR-000024'
const words=(value:Value):Placed=>({value})
type Box=Readonly<Record<string,Value>>
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
/** 一行を占める横並び。左右の端へ寄せる。 */
const line={...row,WidthMode:'Fill',Justify:'SpaceBetween'}
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const button=(id:string,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'Button.Secondary',props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
/** 節の面。見出しは固定し、中身の余白は面が持つ。list は、行が面の端まで届く中身。 */
const panel=(id:string,label:Value,header:readonly Placed[],children:readonly Placed[],list=false):Placed=>({
 part:id,of:'Container.Panel',props:{label},appearance:{Container:{HeightMode:'Hug'},Content:{Container:list?{PaddingInline:'None',PaddingBlock:'None',Gap:'None'}:{Gap:'L6'}}},slots:{header:[frame(id+'Head',line,header)],children}
})
const title=(id:string,value:Value):Placed=>text(id,'BodyLarge',value,{role:'Heading2',weight:'Semibold'})
/** 期限の段階の件数。0件は出さない。 */
const counted=(id:string,of:string):Placed=>frame(id,{...row,Gap:'L3'},[
 {part:id+'Overdue',of:'Badge.Dot',when:not(equals(of+'.overdue',0)),props:{tone:'Error'},children:[words(str('Workbench.Summary.Overdue',{count:bind(of+'.overdue')}))]},
 {part:id+'Today',of:'Badge.Dot',when:not(equals(of+'.today',0)),props:{tone:'Warning'},children:[words(str('Workbench.Summary.Today',{count:bind(of+'.today')}))]}
])
const ready=equals('model.brief.status','Ready')
/** 要約の文を見せられるか。初回と、古くなった要約も本文は見せる。 */
const readable=any(ready,equals('model.brief.status','First'),equals('model.brief.status','Old'))
const about=panel('About',str('Workbench.Summary.About'),[
 title('AboutTitle',str('Workbench.Summary.About')),
 {part:'AboutFold',of:'ExpansionControl.Item',props:{label:str('Workbench.Summary.About'),expanded:not('folded'),onToggle:event('foldAbout')}}
],[
 text('AboutName','HeadingSmall',bind('model.project.name'),{role:'Heading3',tone:'Strong'}),
 {...text('AboutText','BodyMedium',bind('model.project.purpose'),{role:'Paragraph',tone:'Secondary'}),when:not('folded')}
])
const brief=panel('Brief',str('Workbench.Summary.Brief'),[
 title('BriefTitle',str('Workbench.Summary.Brief')),
 {...text('BriefMade','BodySmall',choose(equals('model.brief.status','First'),str('Workbench.Summary.BriefFirst',{made:bind('model.brief.made')}),str('Workbench.Summary.BriefMade',{made:bind('model.brief.made'),previous:bind('model.brief.previous')})),{tone:'Secondary'}),when:readable}
],[
 {group:[
  {...text('BriefOld','BodyMedium',str('Workbench.Summary.BriefOld'),{role:'Status'}),when:equals('model.brief.status','Old')},
  text('BriefHeadline','HeadingSmall',bind('model.brief.headline'),{role:'Heading3',tone:'Strong'}),
  text('BriefText','BodyMedium',bind('model.brief.text'),{role:'Paragraph',tone:'Secondary'}),
  {part:'Impact',of:'Container.Card',when:present('impact'),children:[frame('ImpactBody',{Gap:'L4'},[
   frame('ImpactHead',line,[
    text('ImpactTitle','BodyMedium',bind('impact.title'),{weight:'Bold'}),
    button('ImpactOpen',bind('impact.action'),event('leave','impact',bind('impact.to')))
   ]),
   text('ImpactText','BodyMedium',bind('impact.text'),{role:'Paragraph',tone:'Secondary'})
  ])]},
  frame('EvidenceRow',row,[button('EvidenceOpen',choose('proof',str('Workbench.Summary.CloseEvidence'),str('Workbench.Summary.OpenEvidence')),event('openProof',not('proof')),{expanded:bind('proof')})]),
  {...frame('Evidence',{Gap:'L3'},[
   {part:'EvidenceItem',of:'ListItem.Compact',each:{of:bind('model.brief.evidence'),as:'x',key:bind('x.title')},props:{title:bind('x.title'),supporting:bind('x.id'),chevron:true,onSelect:event('leave',bind('x.title'),bind('x.to'))}}
  ],{role:'Group',label:str('Workbench.Summary.OpenEvidence')}),when:bind('proof')}
 ],when:readable},
 {part:'BriefState',of:'StateView.Primary',when:not(readable),props:{
  kind:choose(equals('model.brief.status','Loading'),'Loading','Failure'),
  message:choose(equals('model.brief.status','Loading'),str('Workbench.Summary.BriefLoading'),str('Workbench.Summary.BriefFailed')),
  description:str('Workbench.Summary.BriefFallback')
 }}
])
/** 判断待ち・宿題の一覧。期限の段階の順は、画面が並べ替えて渡す。 */
const items=(id:string,of:string,empty:Str):Placed=>({part:id+'List',of:'List.Primary',props:{label:bind(of+'.name')},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'AttentionItem.Primary',each:{of:bind(of+'.rows'),as:'x',key:bind('x.key')},props:{
  due:bind('x.urgency'),deadline:bind('x.deadline'),references:bind('x.references'),title:bind('x.title'),
  supporting:bind('x.note'),requester:bind('x.requester'),chevron:true,onSelect:event('leave',bind('x.key'),bind('x.to'))
 }}]
}})
const waiting=panel('Waiting',str('Workbench.Summary.Waiting'),[
 title('WaitingTitle',str('Workbench.Summary.Section',{name:str('Workbench.Summary.Waiting'),count:bind('waiting.count')})),counted('WaitingCounts','waiting')
],[items('Waiting','waiting',str('Workbench.Summary.NoWaiting'))],true)
const homework=panel('Homework',str('Workbench.Summary.Homework'),[
 title('HomeworkTitle',choose('homeworkRead',str('Workbench.Summary.Section',{name:str('Workbench.Summary.Homework'),count:bind('homework.count')}),str('Workbench.Summary.Homework'))),
 frame('HomeworkTools',{...row,Gap:'L4'},[counted('HomeworkCounts','homework'),button('HomeworkOpen',str('Workbench.Summary.OpenHomework'),event('leave','homework',{to:'homework'}))])
],[
 {...items('Homework','homework',str('Workbench.Summary.NoHomework')),when:all('homeworkRead')},
 {...state('HomeworkUnread','Failure',str('Workbench.Summary.HomeworkUnread'),str('Workbench.Summary.HomeworkUnreadAdvice')),when:not('homeworkRead')}
],true)
const reasons:Readonly<Record<Reason,Str>>={Unplanned:str('Workbench.Summary.ReasonUnplanned'),Missing:str('Workbench.Summary.ReasonMissing'),Stale:str('Workbench.Summary.ReasonStale')}
const planned=all(equals('model.plan.status','Ready'),present('milestone'))
/** 名前と値の組。key は、判断に直結する値か。値の大きさや書き方では決めない。 */
const pair=(id:string,label:Value,value:Value,{key=false,note}:{key?:boolean;note?:Placed}={}):Placed=>frame(id,{Gap:'L1'},[text(id+'Label','BodySmall',label,{tone:'Secondary'}),text(id+'Value','BodyLarge',value,{weight:'Semibold',...(key?{tone:'Strong'}:{})}),...(note?[note]:[])])
const milestone=panel('Milestone',str('Workbench.Summary.Milestone'),[
 title('MilestoneTitle',str('Workbench.Summary.Milestone')),
 {...button('MilestoneOpen',str('Workbench.Summary.OpenMilestone'),event('leave','milestone',{to:'work',item:bind('milestone.id')})),when:planned}
],[
 {group:[
  frame('MilestoneName',line,[
   frame('MilestoneNames',{...row,Gap:'L4'},[{part:'MilestoneId',of:'Identifier.Primary',props:{value:bind('milestone.id')}},text('MilestoneVersion','HeadingSmall',bind('milestone.name'),{role:'Heading3',tone:'Strong'})]),
   {part:'MilestoneRisk',of:'Badge.Outlined',props:{tone:choose(present('milestone.risk'),'Warning','Quiet')},children:[words(choose(present('milestone.risk'),str('Workbench.Summary.Risk'),choose(present('milestone.due'),str('Workbench.Summary.RiskUnjudged'),str('Workbench.Summary.RiskUnknown'))))]}
  ]),
  text('MilestoneGoal','BodyMedium',bind('milestone.goal'),{role:'Paragraph',tone:'Secondary'}),
  {...text('MilestoneRiskReason','BodySmall',bind('milestone.risk'),{role:'Paragraph',tone:'Secondary'}),when:present('milestone.risk')},
  frame('MilestoneDates',{...row,Align:'Start',Gap:'L9'},[
   pair('MilestoneDue',str('Workbench.Summary.Due'),choose(present('milestone.due'),bind('milestone.due'),str('Standard.State.Unset')),{key:true,note:{...text('MilestoneRest','BodySmall',str('Workbench.Summary.Remaining',{days:bind('milestone.remaining')}),{tone:'Secondary'}),when:present('milestone.remaining')}}),
   pair('MilestoneForecast',str('Workbench.Summary.Forecast'),choose(present('milestone.forecast'),bind('milestone.forecast'),str('Standard.State.Uncalculated')),{note:{...text('MilestoneReason','BodySmall',str('Workbench.Summary.ForecastReason'),{tone:'Secondary'}),when:not(present('milestone.forecast'))}})
  ])
 ],when:planned},
 {part:'MilestoneState',of:'StateView.Primary',when:not(planned),props:{
  kind:choose(equals('model.plan.status','Failure'),'Failure','Empty'),
  message:choose(equals('model.plan.status','Failure'),str('Workbench.Summary.PlanFailed'),choose(equals('model.plan.status','NoItems'),str('Workbench.Summary.PlanEmpty'),str('Workbench.Summary.NoMilestone')))
 }}
])
const progress:Placed={...panel('Progress',str('Workbench.Summary.Progress'),[
 title('ProgressTitle',str('Workbench.Summary.Progress')),
 text('ProgressBasis','BodySmall',str('Workbench.Summary.ProgressBasis',{time:bind('model.plan.counted')}),{tone:'Secondary'})
],[
 {group:[
  frame('ProgressFigures',{Direction:'Horizontal',Wrap:true,Gap:'L9',Justify:'SpaceBetween'},[
   pair('ProgressPlanned',str('Workbench.Summary.Planned'),concat(bind('figures.planned'),'%')),
   pair('ProgressActual',str('Workbench.Summary.Actual'),concat(bind('figures.actual'),'%'),{key:true}),
   pair('ProgressDifference',str('Workbench.Summary.Difference'),concat(bind('figures.difference'),' pt'),{key:true}),
   pair('ProgressDaily',str('Workbench.Summary.Daily'),choose(present('figures.daily'),concat(bind('figures.daily'),' pt'),str('Standard.State.Uncalculated')))
  ]),
  {part:'Trend',of:'LineChart.Primary',props:{label:str('Workbench.Summary.Trend'),unit:'%',max:100,observed:bind('figures.observed'),points:bind('points'),series:[
   {id:'planned',label:str('Workbench.Summary.Planned'),dashed:true},{id:'actual',label:str('Workbench.Summary.Actual'),until:bind('figures.observed')}
  ]},slots:{legend:[{part:'TrendLegend',of:'Legend.Primary',props:{label:str('Workbench.Summary.Trend')},children:[
   {part:'TrendSeries',of:'LegendItem.Line',each:{of:bind('colors'),as:'c',key:bind('c.id')},props:{label:bind('c.label'),color:bind('c.color'),dashed:equals('c.id','planned')}}
  ]}]}}
 ],when:not(present('missing'))},
 {...state('ProgressState','Empty',str('Workbench.Summary.ProgressMissing',{reason:bind('missing')})),when:present('missing')}
]),when:planned}
const goals:Placed={...panel('Goals',str('Workbench.Summary.Goals'),[title('GoalsTitle',str('Workbench.Summary.Goals'))],[
 {...state('NoGoals','Empty',str('Workbench.Summary.NoGoals')),when:not(present('model.plan.goals'))},
 {part:'GoalList',when:present('model.plan.goals'),of:'List.Primary',props:{label:str('Workbench.Summary.Goals')},slots:{children:[
  {part:'Goal',of:'ListItem.Primary',each:{of:bind('model.plan.goals'),as:'g',key:bind('g.id')},props:{title:bind('g.name'),chevron:true,onSelect:event('leave',bind('g.id'),{to:'work',item:bind('g.id')})},slots:{
   overline:[text('GoalId','BodyMedium',bind('g.id'),{tone:'Muted'})],
   supporting:[{part:'GoalProgress',of:'ProgressBar.Primary',props:{title:str('Workbench.Summary.GoalDone'),done:bind('g.done'),total:bind('g.total')}}]
  }}
 ]}}
],true),when:planned}
const breakdown:Placed={...panel('Breakdown',str('Workbench.Summary.Breakdown'),[
 frame('BreakdownName',{...row,Gap:'L4'},[title('BreakdownTitle',str('Workbench.Summary.Breakdown')),text('BreakdownScope','BodySmall',str('Workbench.Summary.BreakdownScope'),{tone:'Secondary'})]),
 button('BreakdownAll',str('Workbench.Summary.AllTasks',{count:bind('tasks')}),event('leave','tasks',{to:'work',item:bind('milestone.id'),part:'tasks'}))
],[
 // 状態の名前・件数・行き先は、棒と同じ状態の値から、色は棒が描いた系列の色から取る。
 {part:'BreakdownChart',of:'BarChart.PercentStacked',props:{label:str('Workbench.Summary.Breakdown'),unit:str('Workbench.Summary.Tasks'),series:repeat({of:bind('model.plan.states'),as:'s',key:bind('s.state')},{id:bind('s.state'),label:bind('s.name')}),data:bind('bars')},slots:{
  legend:[{part:'BreakdownStates',of:'Legend.Primary',props:{label:str('Workbench.Summary.Breakdown')},children:[{group:[
   {part:'BreakdownState',of:'LegendItem.Square',each:{of:bind('model.plan.states'),as:'s',key:bind('s.state'),only:bind('c.id')},props:{label:bind('c.label'),value:bind('s.count'),color:bind('c.color'),disabled:equals('s.count',0),onSelect:event('leave',bind('s.state'),{to:'work',item:bind('milestone.id'),part:concat('state:',bind('s.state'))})}}
  ],each:{of:bind('colors'),as:'c',key:bind('c.id')}}]}]
 }}
]),when:planned}
/** 送る列。面を縦に積み、列ごとに独立して送る。 */
const column=(id:string,label:Value,...children:readonly Placed[]):Placed=>({part:id,of:'Frame.Primary',props:{label,memoryId:concat(bind('memoryId'),' '+id)},appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L4'}},children})
const wide=not('narrow'),shown=equals('model.status','Ready')
const now=[about,brief,waiting,homework],plan=[milestone,progress,goals,breakdown]
const visible=(when:Test):Value=>choose(when,'Visible','Collapsed')
const signed=(n:number)=>n>0?'+'+n:String(n).replace('-','−')
const order:Readonly<Record<Urgency,number>>={Overdue:0,Today:1,Later:2}
/** 期限の段階の順に並べ、件数を数える。同じ段階の中は、渡された順を保つ。 */
const listed=(name:Str,given:readonly Item[])=>({
 name,rows:given.toSorted((a,b)=>order[a.urgency]-order[b.urgency]),count:given.length,
 overdue:given.filter(x=>x.urgency==='Overdue').length,today:given.filter(x=>x.urgency==='Today').length
})
/** 低い画面：見出しは面の高さの 65% までとし、超えた分は見出しの中を送る。本文は、一覧と詳細に最小の高さを残したまま、全体を送る。 */
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
/** 低い画面で、一覧と詳細に残す高さ。 */
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
export default {
 id:'SCR-000024',
 name:'Summary',
 types:{
  Status:['Loading','Failure','Denied','Ready'],
  // part は、行き先の中で見せる部分。作業では、試行・判断・タスクの状態の名前。
  Destination:[{to:['work'],item:'text',part:'text?'},{to:['topic'],item:'text'},{to:['homework'],item:'text?'},{to:['comparison']}],
  Urgency:['Overdue','Today','Later'],
  Item:{key:'text',urgency:'Urgency',deadline:'text',references:'text[]',title:'text',note:'text?',requester:'text?',to:'Destination'},
  Evidence:{id:'text',title:'text',to:'Destination'},
  Impact:{title:'text',text:'text',action:'text',to:'Destination'},
  BriefStatus:['Ready','First','Old','Loading','Failed'],
  Brief:{status:'BriefStatus',made:'text',previous:'text',headline:'text',text:'text',impact:'Impact?',evidence:'Evidence[]'},
  Reason:['Unplanned','Missing','Stale'],
  // remaining は予定日までの日数。risk は、日程に注意が要ると判断した根拠で、判断していなければ省く。forecast は完了予測。
  Milestone:{id:'text',name:'text',goal:'text',due:'text?',remaining:'number?',risk:'text?',forecast:'text?'},
  Goal:{id:'text',name:'text',done:'number',total:'number'},
  StateCount:{state:'text',name:'text',count:'number'},
  // actual は観測した日の分だけを持つ。
  Trend:{dates:'text[]',planned:'number[]',actual:'number[]'},
  PlanStatus:['Ready','None','NoItems','Failure'],
  Plan:{status:'PlanStatus',counted:'text',milestone:'Milestone?',trend:'Trend?',missing:'Reason?',goals:'Goal[]',states:'StateCount[]'},
  Project:{name:'text',purpose:'text'},
  // homework を省くと、読めなかったことを示す。
  Model:{status:'Status',observed:'text',project:'Project',brief:'Brief',waiting:'Item[]',homework:'Item[]?',plan:'Plan'},
  Listed:{name:'str',rows:'Item[]',count:'number',overdue:'number',today:'number'},
  Figures:{planned:'number',actual:'number',difference:'text',daily:'text?',observed:'number'}
 },
 properties:{
  model:{type:'Model',note:'表示する対象。取得中・取得できない・権限なしも、この値の状態で渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text?',note:'選んだ見せ方と位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  folded:{type:'boolean',state:true,default:false,remember:'memoryId',note:'概要を畳んだか'},
  proof:{type:'boolean',state:true,default:false,remember:'memoryId',note:'要約の根拠を開いたか'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で見せる側'},
  side:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で見せる側。0 は現在の状況、1 は計画'},
  left:{type:'text?',state:true,remember:'memoryId',note:'最後に進んだ行の番号。戻ったときに焦点を戻す'},
  result:{type:'str',state:true,default:'',note:'更新の結果'},
  waiting:{type:'Listed',get:({model}:Scope)=>listed(str('Workbench.Summary.Waiting'),model.waiting)},
  homeworkRead:{type:'boolean',note:'宿題を読めたか。0件は読めたうちに入れ、読めなかったことと分ける',get:({model}:Scope)=>!!model.homework},
  homework:{type:'Listed',get:({model}:Scope)=>listed(str('Workbench.Summary.Homework'),model.homework??[])},
  impact:{type:'Impact?',get:({model}:Scope)=>model.brief.impact},
  milestone:{type:'Milestone?',get:({model}:Scope)=>model.plan.milestone},
  missing:{type:'str?',note:'加重進捗を出せない理由',get:({model}:Scope)=>{const why=model.plan.missing??(model.plan.trend?.actual.length?undefined:'Missing');return why&&reasons[why]}},
  figures:{type:'Figures',get:({model}:Scope)=>{
   const {planned=[],actual=[]}=model.plan.trend??{},at=Math.max(0,actual.length-1),p=planned[at]??0,a=actual[at]??0,before=actual[at-1]
   return {planned:p,actual:a,difference:signed(a-p),...(before===undefined?{}:{daily:signed(a-before)}),observed:at}
  }},
  points:{type:'LineChart.LinePoint[]',get:({model}:Scope)=>(model.plan.trend?.dates??[]).map((x,i)=>({x,values:{planned:model.plan.trend?.planned[i]??null,actual:model.plan.trend?.actual[i]??null}}))},
  bars:{type:'BarChart.BarDatum[]',get:({model}:Scope)=>[{id:'all',values:Object.fromEntries(model.plan.states.map(s=>[s.state,s.count]))}]},
  tasks:{type:'number',get:({model}:Scope)=>model.plan.states.reduce((n,s)=>n+s.count,0)}
 },
 events:{
  refresh:{returns:'boolean',note:'最新の値を取り直す要求。取り直せたら true。false のときは、画面は前回の表示を残す'},
  open:{args:['Destination'],note:'根拠・判断・宿題・計画の、元の記録がある画面へ進む要求'},
  detach:{note:'同じ表示を別に開く要求'}
 },
 methods:{
  update:{run:({refresh,setResult}:Methods)=>setResult(refresh()?str('Workbench.Summary.Refreshed'):str('Workbench.Summary.RefreshFailed'))},
  foldAbout:{run:({folded,setFolded}:Methods)=>setFolded(!folded)},
  openProof:{args:['boolean'],run:({setProof}:Methods,on:boolean)=>setProof(on)},
  turn:{args:['number'],run:({setSide}:Methods,to:number)=>setSide(to)},
  show:{args:['SplitSwitcher.SplitShown'],run:({setDisplay}:Methods,to:Methods['display'])=>setDisplay(to)},
  leave:{args:['text','Destination'],note:'どの行から進んだかを覚えてから、行き先を頼む',run:({setLeft,open}:Methods,from:string,to:Destination)=>{setLeft(from);open(to)}},
  focus:{public:true,note:'内容へ焦点を移す。前に進んだ行か操作があれば、そこへ戻す',run:({left,model,waiting,homework,narrow,side,display,children}:Methods)=>{
   const w=waiting.rows.findIndex(x=>x.key===left),h=homework.rows.findIndex(x=>x.key===left)
   if(w>=0&&children.WaitingList?.focus(w))return
   if(h>=0&&children.HomeworkList?.focus(h))return
   const g=model.plan.goals.findIndex(x=>x.id===left)
   if(g>=0&&children.GoalList?.focus(g))return
   const from={milestone:children.MilestoneOpen,compare:children.Compare,homework:children.HomeworkOpen,tasks:children.BreakdownAll}[left??'']
   if(from){from.focus();return}
   ;(narrow?side===1:display==='Second')?children.Plan?.focus():children.Now?.focus()
  }}
 },
 composition:{part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
  title:[{part:'Title',of:'Text.HeadingLarge',props:{lines:'Keep'},children:[words(str('Workbench.Function.Summary'))]}],
  actions:[frame('Tools',{...row,Gap:'L4'},[
   {part:'Observed',of:'Text.BodySmall',when:shown,props:{role:'Status',tone:'Secondary'},children:[words(choose(present('result'),concat(bind('result'),'　'),'')),words(str('Workbench.Summary.Observed',{time:bind('model.observed')}))]},
   button('Compare',str('Workbench.Summary.Compare'),event('leave','compare',{to:'comparison'})),
   iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('update')),
   {...iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detach')),when:wide},
   {part:'Shown',of:'SplitSwitcher.Primary',when:all(wide,shown),props:{first:str('Workbench.Summary.Now'),second:str('Workbench.Summary.Plan'),value:bind('display'),onChange:event('show')}}
  ])],
  children:[
   {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:shown,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'Tabs',active:bind('side'),onChange:event('turn')}),regions:[
    {name:str('Workbench.Summary.Now'),min:30,visibility:choose('narrow','Visible',visible(not(equals('display','Second'))))},
    {name:str('Workbench.Summary.Plan'),min:30,visibility:choose('narrow','Visible',visible(not(equals('display','First'))))}
   ]},children:[column('Now',str('Workbench.Summary.Now'),...now),column('Plan',str('Workbench.Summary.Plan'),...plan)]},
   {part:'Unread',of:'StateView.Primary',when:not(shown),props:{
    kind:choose(equals('model.status','Loading'),'Loading',choose(equals('model.status','Failure'),'Failure','Denied')),
    message:choose(equals('model.status','Loading'),str('Workbench.Summary.Loading'),choose(equals('model.status','Failure'),str('Workbench.Summary.Failure'),str('Workbench.Summary.Denied'))),
    description:choose(equals('model.status','Failure'),str('Workbench.Summary.FailureAdvice'),choose(equals('model.status','Denied'),str('Workbench.Summary.DeniedAdvice')))
   }}
  ]
 }}
} satisfies ScreenDefinition
