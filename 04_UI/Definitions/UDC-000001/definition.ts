import {all,attr,bind,call,choose,concat,equals,event,nodes,not,present,repeat,sequence,str,style,type Definition,type Placed,type Str,type Test,type Value,solid} from '@crdd/design'
import type {ExecutionMonitorMethods as Methods,ExecutionMonitorScope as Scope,ExecutionRun,ExecutionSource,ExecutionTarget} from '@ui/Workbench/ExecutionMonitor'
const title=str('Workbench.Execution.Monitor')
const statusNames={Loading:str('Workbench.Execution.Fetching'),Failure:str('Workbench.Execution.Unavailable'),Denied:str('Workbench.Execution.OutOfScope')}
const runsOf=(source:ExecutionSource):readonly ExecutionRun[]=>source.status==='Ready'?source.runs:[]
const statusOf=(source:ExecutionSource)=>source.status==='Ready'?undefined:statusNames[source.status]
const tally=(runs:readonly ExecutionRun[])=>({running:runs.filter(r=>r.state==='Running').length,waiting:runs.filter(r=>r.state==='Waiting').length})
const phrase=({running,waiting}:ReturnType<typeof tally>)=>running||waiting?str('Workbench.Execution.Counts',{running,waiting}):str('Workbench.Execution.NoneActive')
/** 現在の作業領域とリポジトリ全体の状況。 */
const summaryOf=({source,workspaces,current}:Pick<Scope,'source'|'workspaces'|'current'>)=>{
 const name=workspaces.find(w=>w.key===current)?.name??current,status=statusOf(source),runs=runsOf(source)
 return {workspace:name,now:status??phrase(tally(runs.filter(r=>r.workspace===current))),whole:status??phrase(tally(runs))}
}
/** 現在の作業領域を先頭に、実行のある作業領域ごとのまとまりを作る。現在の作業領域は実行がなくても示す。 */
const placesOf=({source,workspaces,current}:Pick<Scope,'source'|'workspaces'|'current'>)=>
 [...workspaces.filter(w=>w.key===current),...workspaces.filter(w=>w.key!==current)]
  .map(w=>({key:w.key,name:w.name,current:w.key===current,runs:runsOf(source).filter(r=>r.workspace===w.key)}))
  .filter(w=>w.current||w.runs.length)
  .map(w=>({...w,count:{shown:w.runs.length,total:w.runs.length}}))
/** 広い幅（Popover）と狭い幅（全面の Dialog）で同じ構成を使う。side は、配置の名前を分ける語。置く部品は置き方ごとに別の Token を持ち、色と間隔は同じ Token を共有する。 */
const named=(part:string,side:string)=>({part,...(side?{id:side+part}:{})})
/** 面は枠の下まで敷く。 */
const edge={value:-1,unit:'px'} as const
const icon=(part:string,name:string,of='Icon.Small'):Placed=>({part,of,props:{icon:name}})
/** 配置ごとに名前の違う文字。色は、部位 fill の Token を共有する。 */
const colored=(part:string,of:string,fill:string,value:Value,props:Record<string,Value>):Placed=>({part,of,props,children:[{part:'Tint',id:part+'Tint',of:'@Text',appearance:{Fill:style(fill+'.Fill')},children:[{value}]}]})
/** 帯の入口。件数を示し、押すと一覧を開く。press は開閉を頼む操作の名前、open は一覧が開いているか。開いている間は、入口の説明を重ねない。 */
const entrance=(side:''|'Narrow',press:string,open:string):Placed=>({
 part:side+'Tooltip',of:'Tooltip.Primary',props:{label:bind('summary'),show:not(open)},children:[{
  ...named('Trigger',side),of:'@Region',root:true,props:{role:'Button',label:bind('entranceName'),expanded:bind(open),onPress:event(press)},
  appearance:{Flow:'Inline',Direction:'Horizontal',Align:'Center',WidthMode:'Hug',HeightMode:'Auto',ZIndex:0,MinHeight:style('Container.Height'),Gap:style((side||'Trigger')+'.Gap'),PaddingInline:style((side||'Trigger')+'.PaddingInline')},
  children:[
   // 面は、置いた場所の文字色に割合を掛けて描く。
   {...named('Overlay',side),of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:edge,Right:edge,Top:edge,Bottom:edge,ZIndex:-1,Radius:'Inherit',Fill:'Current'}},
   {group:[icon(side+'StatusIcon','monitor'),...(side?[]:[{part:'Status',of:'Text.BodyMedium',children:[{value:bind('status')}]} satisfies Placed])],when:present('status')},
   {group:[
    icon(side+'RunningIcon','signal'),colored(side+'Running','Text.BodyLarge','Running',bind('total.running'),{role:'Strong'}),
    {part:side+'Separator',of:'Divider.Vertical',note:'区切り線は一行の高さに固定する'},
    icon(side+'WaitingIcon','flag'),colored(side+'Waiting','Text.BodyLarge','Waiting',bind('total.waiting'),{role:'Strong'})
   ],when:not(present('status'))},
   ...(side?[]:[icon('Arrow','down','Icon.XXSmall')])
  ]
 }]
})
const count=(side:string,state:'Run'|'Wait',label:Str,value:string):Placed=>({
 part:'Total',id:side+state+'Total',of:'@Text',props:{lines:'Keep'},children:[
  {part:side+state+'TotalLabel',of:'Text.BodySmall',children:[{value:label}]},{value:' '},
  colored(side+state+'TotalValue','Text.BodyMedium',state+'State',choose(present('status'),'—',bind(value)),{role:'Strong'})
 ]
})
const state=(part:string,when:Test|undefined,props:Record<string,Value>):Placed=>({
 part,of:'StateView.Primary',...(when?{when}:{}),props,...(props.description===undefined?{omit:[{parts:['Description'],reason:'添える説明がない'}]}:{})
})
/** 開いた中身。リポジトリ全体の件数と、作業領域ごとの一覧。choose は、行を選んだときの操作。 */
const body=(side:string,choice:(target:Value)=>Value):readonly Placed[]=>[
 {...named('Summary',side),of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Center'},children:[
  icon(side+'RepositoryIcon','repo'),{part:side+'Repository',of:'Text.BodyMedium',props:{lines:'One'},children:[{value:bind('repository')}]},
  {part:'Space',id:side+'SummarySpace',of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fill'}},
  count(side,'Run',str('Workbench.Execution.Running'),'total.running'),count(side,'Wait',str('Workbench.Execution.Waiting'),'total.waiting')
 ]},
 state(side+'Loading',equals('source.status','Loading'),{kind:'Loading',message:str('Workbench.Execution.LoadingMessage')}),
 state(side+'Failure',equals('source.status','Failure'),{kind:'Failure',message:str('Workbench.Execution.FailureMessage'),description:str('Workbench.Execution.FailureAdvice')}),
 state(side+'Denied',equals('source.status','Denied'),{kind:'Denied',message:str('Workbench.Execution.DeniedMessage')}),
 state(side+'Empty',all(equals('source.status','Ready'),not(present('runs'))),{kind:'Empty',message:str('Workbench.Execution.EmptyMessage')}),
 {part:side+'List',of:'List.Section',omit:[{parts:['Disclosure'],reason:'作業領域の節は開閉しない'}],when:present('runs'),note:'現在の作業領域を先頭に置き、実行がなくても示す',props:{
  label:str('Workbench.Execution.ByWorkspace'),
  sections:repeat({of:bind('places'),as:'place',key:bind('place.key')},{
   id:bind('place.key'),name:bind('place.name'),count:bind('place.count'),
   extra:choose('place.current',nodes({part:side+'CurrentMark',of:'Badge.Outlined',children:[{value:str('Workbench.Execution.CurrentWorkspace')}]})),
   empty:nodes(state(side+'PlaceEmpty',undefined,{kind:'Empty',message:str('Workbench.Execution.EmptyWorkspaceMessage')})),
   children:nodes({
    part:side+'Row',of:'ListItem.Primary',each:{of:bind('place.runs'),as:'run',key:bind('run.key')},
    props:{
     chevron:true,title:bind('run.title'),selected:equals('shown',bind('run.attempt.key')),
     onSelect:choice({workspace:bind('run.workspace'),task:bind('run.task.key'),attempt:bind('run.attempt.key')})
    },
    slots:{
     trailing:[
      {...colored(side+'RunState','Text.BodySmall','RunState',str('Workbench.Execution.Running'),{lines:'Keep'}),when:equals('run.state','Running')},
      {...colored(side+'WaitState','Text.BodySmall','WaitState',str('Workbench.Execution.Waiting'),{lines:'Keep'}),when:equals('run.state','Waiting')}
     ],
     supporting:[{...named('Detail',side),of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Baseline',ColumnGap:style('Detail.Gap')},children:[
      {part:'Meta',id:side+'Ids',of:'@Region',appearance:{Flow:'Inline',Direction:'Horizontal',Align:'Center'},children:[
       {part:side+'TaskId',of:'Identifier.Primary',props:{value:bind('run.task.display')}},{...named('Slash',side),of:'@Text',props:{decorative:true},children:[{value:' / '}]},{part:side+'AttemptId',of:'Identifier.Primary',props:{value:bind('run.attempt.display')}}
      ]},
      {...named('Worker',side),of:'@Text',children:[{value:concat(bind('run.ai'),' / ',bind('run.phase'))}]},
      {part:'Meta',id:side+'Elapsed',of:'@Region',appearance:{Flow:'Inline',Direction:'Horizontal',Align:'Center'},children:[icon(side+'ElapsedIcon','time','Icon.XXSmall'),{value:bind('run.elapsed')}]}
     ]}]
    }
   })
  })
 }},
 {part:'Remark',...(side?{id:side+'Remark'}:{}),of:'@Region',when:present('note'),appearance:{Text:{Fill:style('Note.Fill')}},children:[{part:side+'Note',of:'Text.BodySmall',props:{role:'Paragraph'},children:[{value:bind('note')}]}]}
]
// 入口は帯の上に置き、置いた場所の文字色を受け継ぐ。Hover・Pressed・開いた状態の面は、受け継いだ色に掛ける割合（Overlay）で描く。
// 件数の色は帯の上（入口）と面の上（一覧）で役割が違うため、別の部位に分ける。置き場所（Title Bar など）の要素は参照しない。
export default {
 kind:'Components',owner:'ExecutionMonitor',
 types:{
  ExecutionState:['Running','Waiting'],
  ExecutionId:{key:'text',display:'text'},
  ExecutionRun:{key:'text',workspace:'text',task:'ExecutionId',attempt:'ExecutionId',title:'text',state:'ExecutionState',ai:'text',phase:'text',elapsed:'text'},
  ExecutionTarget:{workspace:'text',task:'text',attempt:'text'},
  ExecutionSource:[{status:['Ready'],runs:'ExecutionRun[]'},{status:['Loading']},{status:['Failure']},{status:['Denied']}],
  ExecutionWorkspace:{key:'text',name:'text'}
 },
 properties:{
  repository:{type:'text',note:'リポジトリの表示名。件数はリポジトリ全体で数える'},
  workspaces:{type:'ExecutionWorkspace[]',note:'閲覧できる作業領域。現在の作業領域を先頭に置き、残りは渡した順'},
  current:{type:'text',note:'現在の作業領域'},
  source:{type:'ExecutionSource',note:'一覧の取得結果。Ready のときだけ件数を数え、取得中・取得不能・閲覧範囲外を 0 件として描かない'},
  narrow:{type:'boolean',default:false,note:'狭い幅では全面の Dialog で開く。PC では Popover'},
  shown:{type:'text?',note:'この画面で表示中の試行（行の左端の印で示す）'},
  note:{type:'slot?',note:'一覧の下に添える説明（閲覧の範囲や、選んだときの行き先など）'},
  pinned:{type:'boolean',default:false,note:'見本で開いた状態を並べて比べるときだけ使う（PC の Popover を開いたまま流れの中に置く）'},
  runs:{get:({source}:Scope)=>runsOf(source)},
  total:{get:({source}:Scope)=>tally(runsOf(source))},
  status:{type:'str?',get:({source}:Scope)=>statusOf(source),note:'一覧を取得できていないときの文字。取得できたときは持たない'},
  places:{get:({source,workspaces,current}:Scope)=>placesOf({source,workspaces,current})},
  summary:{type:'str',get:({source,workspaces,current,repository}:Scope)=>{
   const {workspace,now,whole}=summaryOf({source,workspaces,current})
   return str('Workbench.Execution.Summary',{workspace,current:now,repository,whole})
  }},
  entranceName:{type:'str',get:({source,workspaces,current,repository}:Scope)=>{
   const {workspace,now,whole}=summaryOf({source,workspaces,current})
   return str('Workbench.Execution.Entrance',{workspace,current:now,repository,whole})
  },note:'入口の読み上げ名'},
  expanded:{type:'boolean',state:true,default:false,resets:['narrow'],note:'狭い幅の全面表示を開いているか。幅が変わったら閉じる。PC の開閉は Popover が持つ'}
 },
 events:{
  onOpen:{args:['ExecutionTarget'],note:'選んだ行の行き先。作業領域・Task・試行を区別して渡し、行き先の決定と遷移は利用側が持つ'}
 },
 methods:{
  expand({setExpanded}:Methods){setExpanded(true)},
  hide({setExpanded}:Methods){setExpanded(false)},
  transfer:{
   args:['ExecutionTarget'],note:'狭い幅で行を選んだとき。前の表示へは戻らずに閉じ、閉じた後に、遷移を利用側へ任せる',
   run:({setExpanded,afterUpdate,onOpen}:Methods,target:ExecutionTarget)=>{setExpanded(false);afterUpdate(()=>onOpen(target))}
  }
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Overlay","Opacity",{"Default":"Value.0","Hover":"Base.Interactive.CurrentHover.Opacity","Pressed":"Base.Interactive.CurrentPress.Opacity","Expanded":"@Hover"}),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Plane","Material","Base.Interactive.Control.Material"),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("FocusRing","Fill",solid("Base.Interactive.FocusOnBand.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Running","Fill",solid("Base.Functional.Success.Color")),
   // 実行中の図柄の光。光らせるテーマだけが値を持つ。
   attr("RunningIcon.Plane","Shadow","Value.None"),
   attr("NarrowRunningIcon.Plane","Shadow","Value.None"),
   attr("Waiting","Fill",solid("Base.Functional.Warning.Color")),
   attr("Container","Gap","Base.Spacing.L4.Size"),
   // 入口の図柄・件数の間隔と横の余白。狭い幅では Narrow の値を使う。
   attr("Trigger","Gap","Base.Interactive.Control.Gap"),
   attr("Trigger","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Header","Gap","Base.Interactive.Control.Gap"),
   attr("Summary","Gap","Base.Spacing.L4.Size"),
   // 件数が折り返したときの行の間隔。
   attr("Summary","RowGap","Base.Interactive.Control.Gap"),
   attr("RunState","Fill",solid("Base.Functional.Success.Color")),
   attr("WaitState","Fill",solid("Base.Functional.Warning.Color")),
   attr("Detail","Gap","Base.Spacing.L3.Size"),
   attr("Note","Fill",solid("Base.Structural.Secondary.Color")),
   attr("FocusRing","Offset","Base.Interactive.FocusInset.Offset"),
   attr("Meta","Gap","Base.Spacing.L1.Size"),
   // 狭い幅の表示（利用側が渡す narrow）で詰める、入口の横の余白と間隔。
   attr("Narrow","PaddingInline","Base.Spacing.L2.Size"),
   attr("Narrow","Gap","Base.Spacing.L2.Size"),
   attr('Title','Fill',solid("Base.Structural.Foreground.Color")),
   attr('Title.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
   // 広い幅（Popover）と狭い幅（Dialog）の配置は、名前だけが違い、同じ初期値を持つ。
   ...['','Narrow'].flatMap(side=>[
    ...['Running','Waiting','RunTotalValue','WaitTotalValue'].map(part=>attr(side+part+'.Text','FontWeight','Base.Typography.Bold.FontWeight')),
    attr(side+'Repository.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
    ...['RunState','WaitState'].map(part=>attr(side+part+'.Text','FontWeight','Base.Typography.Medium.FontWeight')),
    attr(side+'Separator.Container','HeightMode','Value.Fixed')
   ])
  ]}
 },
 composition:{group:[
  {part:'Popover',of:'Popover.Primary',when:not('narrow'),props:{label:title,pinned:bind('pinned')},slots:{
   trigger:[entrance('','toggle','open')],
   children:[{part:'Panel',of:'@Region',appearance:{Gap:style('Container.Gap')},children:[
    {part:'Header',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center'},children:[
     icon('TitleIcon','monitor'),colored('Title','Text.BodyLarge','Title',title,{role:'Strong'}),{part:'Space',of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fill'}},
     {part:'CloseButton',of:'IconButton.Primary',props:{label:str('Workbench.Execution.CloseMonitor'),onClick:event('close')},initialFocus:not('pinned'),children:[icon('CloseIcon','close')]}
    ]},
    ...body('',target=>sequence(event('close'),event('onOpen',target)))
   ]}]
  }},
  {group:[
   entrance('Narrow','expand','expanded'),
   {part:'Dialog',of:'Dialog.Primary',note:'戻る操作で閉じ、進む操作で開き直せる',props:{full:true,title,open:bind('expanded'),closeOnBack:true,cancel:event('hide'),reopen:event('expand')},children:[{part:'Panel',id:'NarrowPanel',of:'@Region',appearance:{Gap:style('Container.Gap')},children:[
    {part:'Header',id:'NarrowHeader',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center'},children:[
     {part:'BackButton',of:'Button.Secondary',props:{onClick:call('Dialog.close')},initialFocus:true,children:[icon('BackIcon','back'),{value:str('Workbench.Execution.CloseMonitor')}]}
    ]},
    ...body('Narrow',target=>event('transfer',target))
   ]}]}
  ],when:bind('narrow')}
 ]},
 contrast:[
  // 実行・待ちの文字は、PC の一覧と狭い幅の一覧で同じ Token を使い、それぞれの行の面に載る。
  {front:['RunState','WaitState'],back:['Row.Background','NarrowRow.Background']},
  {front:['TaskId.Text','AttemptId.Text'],back:'Row.Background'},
  {front:['NarrowTaskId.Text','NarrowAttemptId.Text'],back:'NarrowRow.Background'}
 ]
} satisfies Definition
