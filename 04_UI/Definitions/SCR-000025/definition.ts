import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Attempt,Command,Draft,Fact,Input,Milestone,Objective,PlanAndWorkMethods as Methods,PlanAndWorkScope as Scope,Reference,Result,Task,Terms,View,WorkState} from '@ui/Workbench/screens/SCR-000025'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
/** 一行を占める横並び。左右の端へ寄せる。 */
const line={...row,WidthMode:'Fill',Justify:'SpaceBetween'}
const stack={WidthMode:'Fill',Gap:'L4'}
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const paragraph=(id:string,value:Value):Placed=>text(id,'BodyMedium',value,{role:'Paragraph'})
const secondary=(id:string,value:Value):Placed=>text(id,'BodySmall',value,{tone:'Secondary'})
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const badge=(id:string,label:Value,tone:Value,variant='Dot'):Placed=>({part:id,of:'Badge.'+variant,props:{tone},children:[words(label)]})
const when=(test:Test,placed:Placed):Placed=>({...placed,when:test})
/** 名前と値の組。 */
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
/** 番号に当たる対象の、名前・状態を引く。 */
const factOf=(id:Value,name:string)=>({of:bind('facts'),as:name,key:bind(name+'.id'),only:id})
/** 別の対象への行。押すと、同じ画面でその対象を選ぶ。 */
const objects=(id:string,label:Value,of:string,empty:Value):Placed=>({part:id,of:'List.Primary',props:{label},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'ListItem.Primary',each:{of:bind(of),as:'x',key:bind('x.id')},props:{title:bind('x.name'),overline:bind('x.id'),chevron:true,onSelect:event('choose',bind('x.id'))},slots:{trailing:[badge(id+'State',bind('x.label'),bind('x.tone'))]}}]
}})
/** 根拠・成果物・証拠への行。押すと、記録のある画面へ進む。 */
const references=(id:string,label:Value,of:string,empty:Value):Placed=>({part:id,of:'List.Primary',props:{label},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'ListItem.Primary',each:{of:bind(of),as:'x',key:bind('x.id')},props:{title:bind('x.title'),supporting:nodes(text(id+'Id','BodySmall',bind('x.id'),{tone:'Muted'})),chevron:true,onSelect:event('leave',bind('x.to'))}}]
}})
const states:Readonly<Record<WorkState,Readonly<{label:Str;tone:Fact['tone'];lane?:string}>>>={
 Planned:{label:str('Workbench.PlanAndWork.State.Planned'),tone:'Quiet'},
 Active:{label:str('Workbench.PlanAndWork.State.Active'),tone:'Accent'},
 Untried:{label:str('Workbench.PlanAndWork.State.Untried'),tone:'Quiet',lane:'Untried'},
 Queued:{label:str('Workbench.PlanAndWork.State.Queued'),tone:'Neutral',lane:'Queued'},
 Running:{label:str('Workbench.PlanAndWork.State.Running'),tone:'Accent',lane:'Running'},
 Waiting:{label:str('Workbench.PlanAndWork.State.Waiting'),tone:'Warning',lane:'Waiting'},
 Paused:{label:str('Workbench.PlanAndWork.State.Paused'),tone:'Warning',lane:'Stopped'},
 Failed:{label:str('Workbench.PlanAndWork.State.Failed'),tone:'Error',lane:'Stopped'},
 Cancelled:{label:str('Workbench.PlanAndWork.State.Cancelled'),tone:'Quiet',lane:'Stopped'},
 Ended:{label:str('Workbench.PlanAndWork.State.Ended'),tone:'Neutral'},
 Done:{label:str('Workbench.PlanAndWork.State.Done'),tone:'Success',lane:'Done'},
 Accepted:{label:str('Workbench.PlanAndWork.State.Accepted'),tone:'Success'},
 Returned:{label:str('Workbench.PlanAndWork.State.Returned'),tone:'Warning'}
}
const lanes=[
 {id:'Untried',title:states.Untried.label},{id:'Queued',title:states.Queued.label},{id:'Running',title:states.Running.label},
 {id:'Waiting',title:states.Waiting.label},{id:'Stopped',title:str('Workbench.PlanAndWork.Lane.Stopped')},{id:'Done',title:states.Done.label}
] as const
/** 日付を、日程の軸の日数にする。 */
const day=(iso:string)=>Date.parse(iso+'T00:00:00Z')/86400000
const short=(iso:string)=>{const [,m,d]=iso.split('-');return Number(m)+'/'+Number(d)}
const unset=str('Standard.State.Unset')
const unowned:Str=str('Workbench.PlanAndWork.Unowned')
const loose='Unassigned'
const views=[
 {id:'hierarchy',label:str('Workbench.PlanAndWork.View.Hierarchy'),icon:'hierarchy'},
 {id:'schedule',label:str('Workbench.PlanAndWork.View.Schedule'),icon:'schedule'},
 {id:'board',label:str('Workbench.PlanAndWork.View.Board'),icon:'board'},
 {id:'dependency',label:str('Workbench.PlanAndWork.View.Dependency'),icon:'dependency'}
] as const
const ready=equals('model.status','Ready'),wide=not('narrow')
const noMatch=state('NoMatch','NoResults',str('Workbench.PlanAndWork.NoMatch'),str('Workbench.PlanAndWork.NoMatchAdvice'))
// 四つの見方。どれも、同じ対象・同じ選択を使う。
const status=(id:string,of:Value):Placed=>({...badge(id,bind('s.label'),bind('s.tone')),each:factOf(of,'s')})
const hierarchy:Placed={part:'Hierarchy',of:'TreeGrid.Primary',props:{
 label:str('Workbench.PlanAndWork.View.Hierarchy'),items:bind('tree'),selected:bind('selectedId'),expanded:bind('expanded'),onExpandedChange:event('expand'),onSelect:event('choose'),
 columns:[
  {id:'name',label:str('Workbench.PlanAndWork.Column.Name'),render:nodes({part:'RowName',of:'WorkTreeItem.Grid',each:factOf(bind('row.node.id'),'n'),props:{name:bind('n.name'),identifier:bind('n.code'),level:bind('n.kind')}})},
  {id:'state',label:str('Workbench.PlanAndWork.Column.State'),width:112,render:nodes(status('RowState',bind('row.node.id')))},
  {id:'owner',label:str('Workbench.PlanAndWork.Column.Owner'),width:72,hideBelow:520,render:nodes({...text('RowOwner','BodySmall',bind('o.owner')),each:factOf(bind('row.node.id'),'o')})},
  {id:'due',label:str('Workbench.PlanAndWork.Column.Due'),width:64,hideBelow:420,render:nodes({...text('RowDue','BodySmall',bind('d.due')),each:factOf(bind('row.node.id'),'d')})}
 ]
},slots:{empty:[noMatch]}}
const schedule:Placed={part:'Schedule',of:'Timeline.Primary',props:{
 label:str('Workbench.PlanAndWork.View.Schedule'),items:bind('dated'),selected:bind('selectedId'),expanded:bind('expanded'),onExpandedChange:event('expand'),onSelect:event('choose'),today:bind('today'),initialUnit:'day',
 kinds:{span:str('Workbench.PlanAndWork.Mark.Span'),due:str('Workbench.PlanAndWork.Column.Due'),milestone:str('Workbench.PlanAndWork.Mark.Milestone')}
},slots:{
 render:[{part:'DatedName',of:'WorkTreeItem.Timeline',each:factOf(bind('row.node.id'),'n'),props:{name:bind('n.name'),identifier:bind('n.code'),level:bind('n.kind')}}],
 empty:[{...noMatch,id:'NoDates'}]
}}
const board:Placed={part:'Lanes',of:'Board.Primary',props:{
 label:str('Workbench.PlanAndWork.View.Board'),expanded:bind('openLanes'),onToggle:event('toggleLane'),
 lanes:repeat({of:bind('lanes'),as:'lane',key:bind('lane.id')},{id:bind('lane.id'),title:bind('lane.title'),
  empty:nodes(state('LaneEmpty','Empty',str('Workbench.PlanAndWork.Lane.Empty'))),
  items:repeat({of:bind('lane.cards'),as:'c',key:bind('c.id')},nodes({part:'Card',of:'WorkCard.Primary',props:{identifier:bind('c.id'),name:bind('c.name'),meta:bind('c.meta'),attention:bind('c.attention'),selected:equals('c.id',bind('selectedId')),onSelect:event('choose',bind('c.id'))}}))
 })
}}
const dependency:Placed={part:'Links',of:'Dependency.Primary',props:{
 label:str('Workbench.PlanAndWork.View.Dependency'),memoryId:concat(bind('memoryId'),' Links'),edges:bind('links'),selected:bind('linked'),pathOnly:bind('path'),onSelect:event('choose'),reveal:event('clearTerms'),
 items:repeat({of:bind('nodes'),as:'n',key:bind('n.id')},{id:bind('n.id'),label:bind('n.name'),meta:nodes({part:'NodeId',of:'Identifier.Primary',props:{value:bind('n.id'),essential:true}},badge('NodeState',bind('n.label'),bind('n.tone')))})
},slots:{empty:[{...noMatch,id:'NoLinks'}]}}
const views4=(id:string,placed:Placed,scroll:Value='None'):Placed=>({part:id,of:'Container.Panel',when:equals('view',id.toLowerCase()),props:{label:str('Workbench.PlanAndWork.List'),memoryId:concat(bind('memoryId'),' ',id)},
 appearance:{Content:{Container:{Scroll:scroll,PaddingBlock:'None',PaddingInline:'None',Gap:'None'}}},children:[placed]})
// 詳細
const editable=bind('model.permitted.execute')
/** 依頼の結果。成功・拒否は、その対象を見ている間だけ示す。分からない依頼は、分かるまで残す。 */
const results:Placed={group:[
 {...frame('Pending',stack,[
  {part:'PendingItem',of:'Container.Card',each:{of:bind('pending'),as:'q',key:bind('q.id')},children:[frame('PendingBody',line,[
   frame('PendingWords',{Gap:'L1'},[text('PendingTitle','BodyMedium',str('Workbench.PlanAndWork.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary('PendingNote',str('Workbench.PlanAndWork.PendingNote',{id:bind('q.id')}))]),
   button('Inquire',str('Workbench.PlanAndWork.Inquire'),event('inquire',bind('q.id')))
  ])]}
 ],{role:'Status'}),when:not(equals('pending.length',0))},
 {...paragraph('Outcome',bind('outcome')),props:{role:'Status'},when:present('outcome')}
]}
/** 一覧の先頭の知らせ。まだ番号のない作成の依頼と、狭い幅で詳細に隠れる結果を示す。 */
const notices:Placed={...frame('ListNotices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[
 {part:'MadeItem',of:'Container.Card',each:{of:bind('made'),as:'q',key:bind('q.id')},children:[frame('MadeBody',line,[
  frame('MadeWords',{Gap:'L1'},[text('MadeTitle','BodyMedium',str('Workbench.PlanAndWork.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary('MadeNote',str('Workbench.PlanAndWork.PendingNote',{id:bind('q.id')}))]),
  button('InquireMade',str('Workbench.PlanAndWork.Inquire'),event('inquire',bind('q.id')))
 ])]},
 {...paragraph('ListNotice',bind('told')),props:{role:'Status'},when:present('told')}
]),when:any(present('told'),not(equals('made.length',0)))}
/** 前の依頼の結果が分からない間は、押せない。理由は、詳細の先頭に示す。 */
const control=(id:string,label:Value,command:Value,test:Test,variant?:string):Placed=>when(test,button(id,label,event('run',command),{disabled:bind('waiting')},variant))
const taskIs=(...list:readonly WorkState[]):Test=>any(...list.map(x=>equals('task.state',x)))
const goalIs=(...list:readonly WorkState[]):Test=>any(...list.map(x=>equals('objective.state',x)))
const denied=when(not(editable),secondary('Denied',str('Workbench.PlanAndWork.ReadOnly')))
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>({part:id+'Field',of:'FormField.Primary',props:{label,required,...(props.error===undefined?{}:{error:props.error})},children:[{part:id,of,props:Object.fromEntries(Object.entries({label,...(required?{required:true}:{}),...props}).filter(([k])=>k!=='error'))}]})
/** 判断の枠。保存と適用を分ける。 */
const decision:Placed={part:'Decision',of:'Container.Card',when:present('decision'),children:[frame('DecisionBody',{Gap:'L6'},[
 frame('DecisionHead',line,[text('DecisionTitle','BodyLarge',bind('decision.question'),{role:'Strong',weight:'Bold'}),
  badge('DecisionState',choose(equals('decision.state','Open'),str('Workbench.PlanAndWork.Decision.Open'),choose(equals('decision.state','Saved'),str('Workbench.PlanAndWork.Decision.Saved'),str('Workbench.PlanAndWork.Decision.Applied'))),choose(equals('decision.state','Applied'),'Success','Warning'),'Outlined')]),
 paragraph('DecisionWhy',bind('decision.why')),
 frame('DecisionBasis',row,[secondary('DecisionBasisLabel',str('Workbench.PlanAndWork.Decision.Basis')),button('OpenBasis',bind('decision.attempt'),event('showAttempt',bind('decision.attempt')))]),
 {...frame('Stale',{Gap:'L3'},[
  paragraph('StaleNote',str('Workbench.PlanAndWork.Decision.Stale',{attempt:bind('stale.basis')})),
  {...pair('StaleReason',str('Workbench.PlanAndWork.Reason'),bind('stale.reason')),when:present('stale.reason')},
  frame('StaleActs',row,[button('DropStale',str('Workbench.PlanAndWork.Decision.DropStale'),event('dropStale'))])
 ],{role:'Status'}),when:present('stale')},
 {group:[
  {part:'Answer',of:'RadioGroup.Primary',props:{label:str('Workbench.PlanAndWork.Decision.Answer'),value:bind('picked'),error:choose('unanswered',str('Workbench.PlanAndWork.Decision.Choose')),onChange:event('answer'),options:repeat({of:bind('decision.options'),as:'x',key:bind('x.id')},{id:bind('x.id'),label:bind('x.label'),description:bind('x.effect')})}},
  field('Reason',str('Workbench.PlanAndWork.Reason'),'TextArea.Primary',{value:bind('draft.reason'),onChange:event('explain')}),
  frame('AnswerActs',row,[button('SaveAnswer',str('Workbench.PlanAndWork.Decision.Save'),event('saveAnswer'),{disabled:bind('waiting')},'Primary'),when(bind('rewriting'),button('KeepAnswer',str('Standard.Action.Cancel'),event('dropDraft')))]),
  secondary('SaveNote',str('Workbench.PlanAndWork.Decision.SaveNote'))
 ],when:all(editable,'answering')},
 {group:[
  pairs('SavedPairs',pair('SavedOption',str('Workbench.PlanAndWork.Decision.Answer'),bind('savedOption')),{...pair('SavedReason',str('Workbench.PlanAndWork.Reason'),bind('decision.reason')),when:present('decision.reason')}),
  when(editable,frame('ApplyActs',row,[button('Apply',str('Workbench.PlanAndWork.Decision.Apply'),event('run',{do:'apply',target:bind('selectedId'),attempt:bind('decision.attempt')}),{disabled:bind('waiting')},'Primary'),button('Rewrite',str('Workbench.PlanAndWork.Decision.Rewrite'),event('rewrite'),{disabled:bind('waiting')})]))
 ],when:all(equals('decision.state','Saved'),not('answering'))},
 {group:[
  pairs('AppliedPairs',pair('AppliedOption',str('Workbench.PlanAndWork.Decision.Answer'),bind('savedOption')),{...pair('AppliedReason',str('Workbench.PlanAndWork.Reason'),bind('decision.reason')),when:present('decision.reason')}),
  {...paragraph('AppliedResult',bind('decision.result')),when:present('decision.result')}
 ],when:equals('decision.state','Applied')},
 {...denied,id:'DecisionDenied'}
])]}
const attempts:Placed={group:[
 when(equals('task.attempts.length',0),state('NoAttempts','Empty',str('Workbench.PlanAndWork.Attempt.None'))),
 {part:'Attempts',of:'Accordion.Primary',when:not(equals('task.attempts.length',0)),props:{expanded:bind('openAttempts'),onExpandedChange:event('openAttempt'),items:repeat({of:bind('attemptRows'),as:'a',key:bind('a.id')},{
  id:bind('a.id'),
  title:nodes(frame('AttemptName',row,[{part:'AttemptId',of:'Identifier.Primary',props:{value:bind('a.id'),essential:true}},badge('AttemptState',bind('a.label'),bind('a.tone'))])),
  supplement:nodes(secondary('AttemptTime',bind('a.time'))),
  body:nodes(frame('AttemptBody',{Gap:'L6',PaddingInline:'L4',PaddingBlock:'L4'},[
   paragraph('AttemptOutcome',bind('a.outcome')),
   {part:'Measures',of:'Table.Primary',when:not(equals('a.measures.length',0)),props:{label:str('Workbench.PlanAndWork.Attempt.Measures'),headers:[nodes(words(str('Workbench.PlanAndWork.Measure.Name'))),nodes(words(str('Workbench.PlanAndWork.Measure.Value'))),nodes(words(str('Workbench.PlanAndWork.Measure.Goal'))),nodes(words(str('Workbench.PlanAndWork.Measure.Met')))],
    rows:repeat({of:bind('a.measures'),as:'m',key:bind('m.name')},{id:bind('m.name'),cells:[nodes(words(bind('m.name'))),nodes(words(bind('m.value'))),nodes(words(bind('m.goal'))),nodes(badge('MeasureMet',choose('m.met',str('Workbench.PlanAndWork.Criterion.Met'),str('Workbench.PlanAndWork.Criterion.Unmet')),choose('m.met','Success','Error')))]})}},
   {part:'Roles',of:'Table.Primary',when:not(equals('a.roles.length',0)),props:{label:str('Workbench.PlanAndWork.Attempt.Roles'),headers:[nodes(words(str('Workbench.PlanAndWork.Role.Name'))),nodes(words(str('Workbench.PlanAndWork.Role.By'))),nodes(words(str('Workbench.PlanAndWork.Measure.Value'))),nodes(words(str('Workbench.PlanAndWork.Role.Remains')))],
    rows:repeat({of:bind('a.roles'),as:'r',key:bind('r.role')},{id:bind('r.role'),cells:[nodes(words(bind('r.role'))),nodes(words(bind('r.by'))),nodes(words(bind('r.result'))),nodes(words(bind('r.remains')))]})}},
   references('AttemptEvidence',str('Workbench.PlanAndWork.Attempt.Evidence'),'a.evidence',str('Workbench.PlanAndWork.Attempt.NoEvidence'))
  ]))
 })}}
]}
const sections=(id:string,label:Value,list:readonly Readonly<{id:string;title:Str;content:readonly Placed[]}>[]):Placed=>({part:id,of:'SectionNavigation.Primary',identity:bind('selectedId'),appearance:{Container:{HeightMode:'Fill'},Content:{HeightMode:'Fill'}},props:{label,sections:list.map(x=>({id:x.id,title:x.title,content:nodes(frame(id+x.id,{Gap:'L6',WidthMode:'Fill'},x.content))}))}})
const overview=str('Workbench.PlanAndWork.Section.Overview'),tasksTitle=str('Workbench.PlanAndWork.Section.Tasks')
const milestone:Placed={...sections('MilestoneSections',str('Workbench.PlanAndWork.Section.Milestone'),[
 {id:'overview',title:overview,content:[paragraph('MilestoneGoal',bind('milestone.goal')),
  pairs('MilestonePairs',pair('MilestoneDue',str('Workbench.PlanAndWork.Mark.Milestone'),bind('subject.due')),pair('MilestoneOwner',str('Workbench.PlanAndWork.Column.Owner'),bind('subject.owner')),pair('MilestoneRest',str('Workbench.PlanAndWork.Unfinished'),str('Workbench.PlanAndWork.Count',{count:bind('unfinished')}))),
  {...secondary('MilestonePast',bind('past')),when:present('past')}]},
 {id:'scope',title:str('Workbench.PlanAndWork.Section.Scope'),content:[text('ScopeIn','BodyMedium',str('Workbench.PlanAndWork.Scope.In'),{weight:'Bold'}),paragraph('ScopeInText',bind('milestone.scope')),text('ScopeOut','BodyMedium',str('Workbench.PlanAndWork.Scope.Out'),{weight:'Bold'}),paragraph('ScopeOutText',bind('milestone.excluded'))]},
 {id:'objectives',title:str('Workbench.PlanAndWork.Section.Objectives'),content:[objects('MilestoneObjectives',str('Workbench.PlanAndWork.Section.Objectives'),'children1',str('Workbench.PlanAndWork.NoObjectives'))]},
 {id:'offerings',title:str('Workbench.PlanAndWork.Section.Offerings'),content:[
  when(equals('milestone.offerings.length',0),state('NoOfferings','Empty',str('Workbench.PlanAndWork.NoOfferings'))),
  {part:'Offerings',of:'Table.Primary',when:not(equals('milestone.offerings.length',0)),props:{label:str('Workbench.PlanAndWork.Section.Offerings'),headers:[nodes(words(str('Workbench.PlanAndWork.Offering.Name'))),nodes(words(str('Workbench.PlanAndWork.Offering.When'))),nodes(words(str('Workbench.PlanAndWork.Column.State')))],rows:repeat({of:bind('milestone.offerings'),as:'f',key:bind('f.name')},{id:bind('f.name'),cells:[nodes(words(bind('f.name'))),nodes(words(bind('f.when'))),nodes(words(bind('f.state')))]})}},
  secondary('OfferingNote',str('Workbench.PlanAndWork.OfferingNote'))]},
 {id:'evidence',title:str('Workbench.PlanAndWork.Section.Evidence'),content:[references('MilestoneEvidence',str('Workbench.PlanAndWork.Section.Evidence'),'milestone.evidence',str('Workbench.PlanAndWork.NoEvidence'))]}
]),when:present('milestone')}
const objective:Placed={...sections('ObjectiveSections',str('Workbench.PlanAndWork.Section.Objective'),[
 {id:'overview',title:overview,content:[paragraph('ObjectiveSummary',bind('objective.summary')),
  pairs('ObjectivePairs',pair('ObjectiveDue',str('Workbench.PlanAndWork.Column.Due'),bind('subject.due')),pair('ObjectiveOwner',str('Workbench.PlanAndWork.Column.Owner'),bind('subject.owner')),pair('ObjectiveRest',str('Workbench.PlanAndWork.Unfinished'),str('Workbench.PlanAndWork.Count',{count:bind('unfinished')}))),
  {...secondary('ObjectivePast',bind('past')),when:present('past')},
  objects('ObjectiveParent',str('Workbench.PlanAndWork.Parent'),'parents',str('Workbench.PlanAndWork.NoParent'))]},
 {id:'criteria',title:str('Workbench.PlanAndWork.Section.Criteria'),content:[
  {part:'Criteria',of:'Table.Primary',props:{label:str('Workbench.PlanAndWork.Section.Criteria'),headers:[nodes(words(str('Workbench.PlanAndWork.Criterion.Text'))),nodes(words(str('Workbench.PlanAndWork.Measure.Met'))),nodes(words(str('Workbench.PlanAndWork.Criterion.Note')))],
   rows:repeat({of:bind('objective.criteria'),as:'c',key:bind('c.text')},{id:bind('c.text'),cells:[nodes(words(bind('c.text'))),nodes(badge('CriterionResult',choose(equals('c.result','Met'),str('Workbench.PlanAndWork.Criterion.Met'),choose(equals('c.result','Unmet'),str('Workbench.PlanAndWork.Criterion.Unmet'),str('Workbench.PlanAndWork.Criterion.Unknown'))),choose(equals('c.result','Met'),'Success',choose(equals('c.result','Unmet'),'Error','Warning')))),nodes(words(bind('c.note')))]})}},
  references('CriteriaEvidence',str('Workbench.PlanAndWork.Attempt.Evidence'),'objective.evidence',str('Workbench.PlanAndWork.Attempt.NoEvidence')),
  {part:'Acceptance',of:'Container.Card',when:present('objective.acceptance'),children:[frame('AcceptanceBody',{Gap:'L6'},[
   text('AcceptanceTitle','BodyLarge',str('Workbench.PlanAndWork.Acceptance.Title'),{role:'Strong',weight:'Bold'}),
   {group:[
    secondary('AcceptanceNote',str('Workbench.PlanAndWork.Acceptance.Note')),
    {part:'AcceptanceAnswer',of:'RadioGroup.Primary',props:{label:str('Workbench.PlanAndWork.Acceptance.Answer'),value:bind('picked'),error:choose('unanswered',str('Workbench.PlanAndWork.Acceptance.Choose')),description:choose('unmet',str('Workbench.PlanAndWork.Acceptance.Blocked')),onChange:event('answer'),options:[
     {id:'Accept',label:str('Workbench.PlanAndWork.Acceptance.Accept'),disabled:bind('unmet')},{id:'Return',label:str('Workbench.PlanAndWork.Acceptance.Return')},{id:'Hold',label:str('Workbench.PlanAndWork.Acceptance.Hold')}
    ]}},
    field('AcceptanceReason',str('Workbench.PlanAndWork.Reason'),'TextArea.Primary',{value:bind('draft.reason'),onChange:event('explain')}),
    frame('AcceptanceActs',row,[button('Decide',str('Workbench.PlanAndWork.Acceptance.Decide'),event('saveAnswer'),{disabled:bind('waiting')},'Primary')])
   ],when:all(editable,any(equals('objective.acceptance.state','Open'),equals('objective.acceptance.state','Held')))},
   {...paragraph('AcceptanceResult',bind('objective.acceptance.note')),when:present('objective.acceptance.note')},
   {...pair('AcceptanceWhy',str('Workbench.PlanAndWork.Reason'),bind('objective.acceptance.reason')),when:present('objective.acceptance.reason')},
   {...denied,id:'AcceptanceDenied'}
  ])]}]},
 {id:'tasks',title:tasksTitle,content:[objects('ObjectiveTasks',tasksTitle,'children1',str('Workbench.PlanAndWork.NoTasks'))]},
 {id:'control',title:str('Workbench.PlanAndWork.Section.Control'),content:[
  frame('ObjectiveControls',row,[
   control('StartObjective',str('Workbench.PlanAndWork.Run.Start'),{do:'start',target:bind('selectedId'),revision:bind('model.revision')},all(editable,goalIs('Planned','Untried')),'Primary'),
   control('PauseObjective',str('Workbench.PlanAndWork.Run.Pause'),{do:'pause',target:bind('selectedId'),revision:bind('model.revision')},all(editable,goalIs('Running'))),
   control('ResumeObjective',str('Workbench.PlanAndWork.Run.Resume'),{do:'resume',target:bind('selectedId'),revision:bind('model.revision')},all(editable,goalIs('Paused')),'Primary')
  ]),
  when(goalIs('Running','Paused'),secondary('PauseNote',str('Workbench.PlanAndWork.Run.PauseNote'))),
  when(goalIs('Returned'),secondary('ReturnedNote',str('Workbench.PlanAndWork.Run.ReturnedNote'))),
  when(goalIs('Ended','Accepted'),secondary('EndedNote',str('Workbench.PlanAndWork.Run.EndedNote'))),
  {...denied,id:'ObjectiveDenied'}]}
]),when:present('objective')}
const task:Placed={...sections('TaskSections',str('Workbench.PlanAndWork.Section.Task'),[
 {id:'overview',title:overview,content:[
  pairs('TaskPairs',pair('TaskOwner',str('Workbench.PlanAndWork.Column.Owner'),bind('subject.owner')),pair('TaskDue',str('Workbench.PlanAndWork.Column.Due'),bind('subject.due')),pair('TaskAttempts',str('Workbench.PlanAndWork.Section.Attempts'),str('Workbench.PlanAndWork.Count',{count:bind('task.attempts.length')}))),
  {...secondary('TaskPast',bind('past')),when:present('past')},
  objects('TaskParent',str('Workbench.PlanAndWork.Parent'),'parents',str('Workbench.PlanAndWork.NoParent'))]},
 {id:'execution',title:str('Workbench.PlanAndWork.Section.Execution'),content:[
  decision,
  frame('TaskControls',row,[
   control('StartTask',str('Workbench.PlanAndWork.Run.Start'),{do:'start',target:bind('selectedId'),revision:bind('model.revision')},all(editable,taskIs('Untried'),not('blocked')),'Primary'),
   control('RetryTask',str('Workbench.PlanAndWork.Run.Retry'),{do:'start',target:bind('selectedId'),revision:bind('model.revision')},all(editable,taskIs('Failed','Cancelled')),'Primary'),
   when(all(editable,taskIs('Running','Queued')),button('CancelTask',str('Workbench.PlanAndWork.Run.Cancel'),event('askCancel'),{disabled:bind('waiting')}))
  ]),
  when(all(taskIs('Untried'),'blocked'),secondary('BlockedNote',str('Workbench.PlanAndWork.Run.Blocked'))),
  when(taskIs('Paused'),secondary('PausedNote',str('Workbench.PlanAndWork.Run.PausedNote'))),
  when(taskIs('Done'),secondary('DoneNote',str('Workbench.PlanAndWork.Run.DoneNote'))),
  when(not(present('decision')),{...denied,id:'TaskDenied'})]},
 {id:'definition',title:str('Workbench.PlanAndWork.Section.Definition'),content:[paragraph('TaskDefinition',bind('task.definition')),
  objects('Requires',str('Workbench.PlanAndWork.Requires'),'requires',str('Workbench.PlanAndWork.NoRequires')),
  {...objects('Related',str('Workbench.PlanAndWork.Related'),'related',str('Workbench.PlanAndWork.NoRelated')),when:not(equals('related.length',0))}]},
 {id:'products',title:str('Workbench.PlanAndWork.Section.Products'),content:[references('Products',str('Workbench.PlanAndWork.Section.Products'),'task.products',str('Workbench.PlanAndWork.NoProducts'))]},
 {id:'attempts',title:str('Workbench.PlanAndWork.Section.Attempts'),content:[attempts]}
]),when:present('task')}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.PlanAndWork.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},
 appearance:{Content:{Container:{Scroll:'None',PaddingBlock:'None',PaddingInline:'None',Gap:'None'}}},slots:{
 header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
  frame('DetailTop',line,[
   frame('DetailNames',row,[{part:'DetailId',of:'Identifier.Copyable',when:present('subject'),props:{value:bind('subject.id')}},when(present('subject'),badge('DetailState',bind('subject.label'),bind('subject.tone')))]),
   frame('DetailActs',{...row,Gap:'L3'},[
    when(all(editable,'revisable'),button('Edit',str('Workbench.PlanAndWork.Edit'),event('openForm','edit'),{disabled:bind('waiting')})),
    when(all(editable,present('subject'),not('settled')),button('Reschedule',str('Workbench.PlanAndWork.Reschedule'),event('openForm','due'),{disabled:bind('waiting')}))
   ])
  ]),
  when(present('subject'),text('DetailName','HeadingSmall',bind('subject.name'),{role:'Heading2',tone:'Strong'})),
  results
 ])],
 children:[milestone,objective,task,
  when(not(present('subject')),state('NoSubject',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.PlanAndWork.Unselected'),str('Workbench.PlanAndWork.Missing',{id:bind('selectedId')})),choose(equals('selectedId',''),undefined,str('Workbench.PlanAndWork.MissingAdvice'))))]
}}
// 対話
const kindOptions=[{id:'Objective',label:str('Workbench.PlanAndWork.Kind.Objective')},{id:'Task',label:str('Workbench.PlanAndWork.Kind.Task')}]
const input=(id:string,label:Value,of:string,key:string,props:Box={},required=false):Placed=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},required)
const formDialog:Placed={part:'FormDialog',of:'Dialog.Primary',when:present('form'),appearance:{Container:{WidthMode:'Fixed',Width:{value:92,unit:'%'}}},props:{title:choose(equals('form','create'),str('Workbench.PlanAndWork.Form.Create'),choose(equals('form','edit'),str('Workbench.PlanAndWork.Form.Edit'),str('Workbench.PlanAndWork.Reschedule'))),cancel:event('closeForm')},children:[frame('FormBody',{Gap:'L6',WidthMode:'Fill'},[
 {group:[
  when(equals('form','create'),frame('FormKindRow',row,[{part:'FormKind',of:'SegmentedControl.Primary',props:{label:str('Workbench.PlanAndWork.Form.Kind'),options:kindOptions,value:bind('input.kind'),onChange:event('fill','kind',raised())}}])),
  input('FormName',str('Workbench.PlanAndWork.Form.Name'),'TextField.Primary','name',{invalid:bind('nameMissing'),error:choose('nameMissing',str('Workbench.PlanAndWork.Form.NameMissing'))},true),
  input('FormParent',str('Workbench.PlanAndWork.Parent'),'Select.Primary','parent',{options:bind('parentOptions')}),
  input('FormOwner',str('Workbench.PlanAndWork.Column.Owner'),'TextField.Primary','owner'),
  input('FormDue',str('Workbench.PlanAndWork.Column.Due'),'DateField.Date','due'),
  input('FormDefinition',str('Workbench.PlanAndWork.Form.Definition'),'TextArea.Primary','definition',{rows:5}),
  when(equals('input.kind','Objective'),input('FormCriteria',str('Workbench.PlanAndWork.Section.Criteria'),'TextArea.Primary','criteria',{rows:4,invalid:bind('criteriaMissing'),error:choose('criteriaMissing',str('Workbench.PlanAndWork.Form.CriteriaMissing'))},true)),
  when(equals('input.kind','Objective'),secondary('FormCriteriaNote',str('Workbench.PlanAndWork.Form.CriteriaNote')))
 ],when:not(equals('form','due'))},
 {group:[
  pairs('DuePairs',pair('DueNow',str('Workbench.PlanAndWork.Form.DueNow'),bind('subject.due')),pair('DueRest',str('Workbench.PlanAndWork.Unfinished'),str('Workbench.PlanAndWork.Count',{count:bind('unfinished')}))),
  input('NewDue',str('Workbench.PlanAndWork.Form.NewDue'),'DateField.Date','due',{invalid:bind('dueMissing'),error:choose('dueMissing',str('Workbench.PlanAndWork.Form.DueMissing'))},true),
  input('DueReason',str('Workbench.PlanAndWork.Reason'),'TextArea.Primary','reason'),
  secondary('DueNote',str('Workbench.PlanAndWork.Form.DueNote'))
 ],when:equals('form','due')},
 {...frame('FormPending',line,[secondary('FormPendingNote',str('Workbench.PlanAndWork.Form.Unsure')),button('InquireForm',str('Workbench.PlanAndWork.Inquire'),event('inquire',bind('sent')))],{role:'Alert'}),when:all('formUnsure',present('sent'))},
 {...text('FormFailure','BodyMedium',bind('formFailure'),{role:'Alert'}),when:present('formFailure')},
 frame('FormActs',{...row,Justify:'End'},[button('FormCancel',str('Standard.Action.Cancel'),event('closeForm')),button('FormSave',str('Workbench.PlanAndWork.Form.Save'),event('saveForm'),{disabled:bind('formUnsure')},'Primary')])
])]}
const asked={confirm:{note:'確定'},cancel:{note:'取消。閉じる・Esc も同じ'}}
const confirm=(title:Value,loss:Value,action:Value):Placed=>({part:'Dialog',of:'Dialog.Primary',props:{title,cancel:event('cancel')},children:[
 text('Loss','BodyMedium',loss,{role:'Paragraph'}),frame('Actions',{...row,PaddingBlockStart:'L6'},[button('Cancel',str('Standard.Action.Cancel'),event('cancel')),button('Run',action,event('confirm'),undefined,'Danger')])
]})
const empty:Terms={turn:0,query:'',milestone:'',objective:'',state:''}
const same=(a:Input,b:Input)=>(Object.keys(a) as (keyof Input)[]).every(k=>a[k]===b[k])
const blankInput:Input={kind:'Task',name:'',parent:'',owner:'',due:'',definition:'',criteria:'',reason:''}
/** 低い画面：見出しは面の高さの 65% までとし、超えた分は見出しの中を送る。本文は、一覧と詳細に最小の高さを残したまま、全体を送る。 */
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
/** 低い画面で、一覧と詳細に残す高さ。 */
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
/** 一行に一つ書いた受入条件。空の行は数えない。 */
const linesOf=(x:string)=>x.split('\n').map(line=>line.trim()).filter(Boolean)
export default {
 id:'SCR-000025',
 name:'PlanAndWork',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  View:views.map(x=>x.id),
  Status:['Loading','Failure','Denied','Ready'],
  WorkState:Object.keys(states) as (keyof typeof states)[],
  Kind:['Milestone','Objective','Task'],
  // 記録のある画面。change はコミット。
  ReferenceTo:['work','topic','homework','meeting','file','change','transfer'],
  Reference:{to:'ReferenceTo',item:'text',part:'text?'},
  Record:{id:'text',title:'text',to:'Reference'},
  // 前の期限と、変えた理由。
  Past:{due:'text',reason:'text'},
  Offering:{name:'text',when:'text',state:'text'},
  // 日付は YYYY-MM-DD。
  Milestone:{id:'text',name:'text',goal:'text',state:'WorkState',owner:'text?',due:'text?',past:'Past[]',scope:'text',excluded:'text',offerings:'Offering[]',evidence:'Record[]'},
  CriterionResult:['Met','Unmet','Unknown'],
  Criterion:{text:'text',result:'CriterionResult',note:'text'},
  AcceptanceState:['Open','Held','Accepted','Returned'],
  Acceptance:{state:'AcceptanceState',note:'text?',reason:'text?'},
  Objective:{id:'text',milestone:'text?',name:'text',summary:'text',state:'WorkState',owner:'text?',due:'text?',past:'Past[]',criteria:'Criterion[]',evidence:'Record[]',acceptance:'Acceptance?'},
  Option:{id:'text',label:'text',effect:'text'},
  DecisionState:['Open','Saved','Applied'],
  Decision:{question:'text',why:'text',attempt:'text',options:'Option[]',state:'DecisionState',option:'text?',reason:'text?',result:'text?'},
  Measure:{name:'text',value:'text',goal:'text',met:'boolean'},
  Role:{role:'text',by:'text',result:'text',remains:'text'},
  Attempt:{id:'text',state:'WorkState',started:'text',ended:'text?',outcome:'text',measures:'Measure[]',roles:'Role[]',evidence:'Record[]'},
  // attempts は新しい順。
  Task:{id:'text',objective:'text?',name:'text',definition:'text',state:'WorkState',owner:'text?',start:'text?',due:'text?',past:'Past[]',requires:'text[]',related:'text[]',products:'Record[]',attempts:'Attempt[]',decision:'Decision?'},
  // 受け付けたが、結果が分からない依頼。target は対象の番号で、作成の依頼は空。command は頼んだ内容で、結果が分かるまで、対象の値には反映しない。
  Request:{id:'text',target:'text',label:'text',command:'Command'},
  Permission:{execute:'boolean'},
  // revision は、作業の定義・実行の状態・受入条件の判定を合わせた、いまの版。
  Model:{status:'Status',revision:'text',today:'text',milestones:'Milestone[]',objectives:'Objective[]',tasks:'Task[]',requests:'Request[]',permitted:'Permission'},
  Arrival:{turn:'number',item:'text',part:'text?'},
  Verdict:['Accept','Return','Hold'],
  // attempt は、回答する判断のもとになった試行。revision は、確かめたときの計画の版。いまの値と違えば、置く側が断る。
  // criteria は目標だけに添える。文を変えた条件は、判定を未確認に戻して渡す。
  Command:[
   {do:['start','pause','resume','cancel'],target:'text',revision:'text'},{do:['apply'],target:'text',attempt:'text'},{do:['inquire'],request:'text'},
   {do:['answer'],target:'text',attempt:'text',option:'text',reason:'text'},{do:['accept'],target:'text',verdict:'text',reason:'text',revision:'text'},
   {do:['save'],id:'text?',kind:'text',name:'text',parent:'text?',owner:'text?',due:'text?',definition:'text',criteria:'Criterion[]?',revision:'text'},{do:['reschedule'],target:'text',due:'text',reason:'text',revision:'text'}
  ],
  OutcomeStatus:['Done','Refused','Unknown'],
  // request は、Unknown のとき model.requests に加えた依頼の番号。
  Outcome:{status:'OutcomeStatus',text:'text',created:'text?',request:'text?'},
  Result:{target:'text',text:'str'},
  Left:{target:'text',item:'text'},
  Fact:{id:'text',kind:'Kind',name:'str',code:'text',state:'WorkState',label:'str',tone:'Badge.BadgeTone',owner:'str',due:'str'},
  Card:{id:'text',name:'text',meta:'str',attention:'str?'},
  Lane:{id:'text',title:'str',cards:'Card[]'},
  AttemptRow:{id:'text',label:'str',tone:'Badge.BadgeTone',time:'text',outcome:'text',measures:'Measure[]',roles:'Role[]',evidence:'Record[]'},
  Terms:{turn:'number',query:'text',milestone:'text',objective:'text',state:'text'},
  TermPart:['query','milestone','objective','state'],
  Opened:{task:'text',attempts:'text[]'},
  // basis は、判断のもとになった試行。受入の判断では空。revision は、書き始めたときの計画の版。
  Draft:{id:'text',basis:'text',revision:'text',option:'text',reason:'text'},
  FormMode:['create','edit','due'],
  Input:{kind:'text',name:'text',parent:'text',owner:'text',due:'text',definition:'text',criteria:'text',reason:'text'},
  FormPart:['kind','name','parent','owner','due','definition','criteria','reason'],
  Choice:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Model',note:'表示する対象。取得中・取得できない・権限なしも、この値の状態で渡す'},
  arrival:{type:'Arrival?',note:'別の画面から渡された対象。turn が変わったときだけ選び直す。part は、試行（attempt:番号）・判断（decision）・受入（acceptance）・タスク（tasks）・状態での絞り込み（state:状態）'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・見方を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  initialView:{type:'text?',note:'最初の表示。別に開いた表示が、元の表示から始めるために使う。知らない値なら、いつもの最初の表示'},
  view:{type:'View',state:true,initial:({initialView}:Pick<Scope,'initialView'>)=>views.find(x=>x.id===initialView)?.id??'hierarchy',remember:'memoryId'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ対象'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた対象の番号。新しい対象が着くまで、利用者の選択を使う'},
  given:{type:'Terms?',state:true,remember:'memoryId',note:'利用者が決めた条件'},
  closed:{type:'text[]',state:true,default:[],remember:'memoryId',note:'畳んだ対象'},
  opened:{type:'Opened[]',state:true,default:[],remember:'memoryId',note:'対象ごとの、開いた試行'},
  openLanes:{type:'text[]',state:true,initial:()=>lanes.map(x=>x.id),remember:'memoryId'},
  path:{type:'boolean',state:true,default:false,remember:'memoryId',note:'選んだタスクの前後だけを見せるか'},
  drafts:{type:'Draft[]',state:true,default:[],resets:['memoryId'],note:'対象ごとの、書きかけの回答'},
  checked:{type:'text?',state:true,note:'選ばずに確定しようとした対象'},
  editing:{type:'text?',state:true,note:'保存した回答を直している対象'},
  left:{type:'Left?',state:true,remember:'memoryId',note:'最後に進んだ記録と、そのとき見ていた対象。戻ったときに焦点を戻す'},
  form:{type:'FormMode?',state:true,resets:['memoryId'],note:'開いている対話。編集と期限は、選んだ対象に行う'},
  input:{type:'Input',state:true,initial:()=>blankInput,resets:['memoryId'],note:'対話の入力'},
  inputBase:{type:'Input',state:true,initial:()=>blankInput,resets:['memoryId'],note:'対話を開いたときの内容。入力があるかを照らす'},
  formChecked:{type:'boolean',state:true,default:false},
  seen:{type:'text',state:true,default:'',note:'対話を開いたときの、計画の版'},
  formFailure:{type:'text?',state:true},
  sent:{type:'text?',state:true,note:'対話から出した、結果が分からない依頼の番号。この依頼の結果だけで、対話を閉じる'},
  result:{type:'Result?',state:true,note:'最後の依頼の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  selectedId:{type:'text',get:({arrival,fresh,chosenId,model}:Scope)=>fresh&&arrival?arrival.item:chosenId??model.milestones.find(x=>x.state==='Active')?.id??''},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細。絞り込みだけを渡されたときは、一覧から始める',get:({fresh,arrival,chosenStep}:Scope)=>fresh?arrival?.part==='tasks'||arrival?.part?.startsWith('state:')?0:1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  terms:{type:'Terms',get:({arrival,given}:Scope)=>{
   if(arrival&&given?.turn!==arrival.turn&&(arrival.part==='tasks'||arrival.part?.startsWith('state:')))return {...empty,turn:arrival.turn,milestone:arrival.item,state:arrival.part.slice(6)&&arrival.part!=='tasks'?arrival.part.slice(6):''}
   return given??empty
  }},
  filtered:{type:'boolean',get:({terms}:Scope)=>!!(terms.query||terms.milestone||terms.objective||terms.state)},
  milestone:{type:'Milestone?',get:({model,selectedId}:Scope)=>model.milestones.find(x=>x.id===selectedId)},
  objective:{type:'Objective?',get:({model,selectedId}:Scope)=>model.objectives.find(x=>x.id===selectedId)},
  task:{type:'Task?',get:({model,selectedId}:Scope)=>model.tasks.find(x=>x.id===selectedId)},
  facts:{type:'Fact[]',note:'すべての対象の、一覧に出す値。先頭は、所属のない対象をまとめる行',get:({model}:Scope):readonly Fact[]=>{
   const of=(kind:Fact['kind'],x:Milestone|Objective|Task):Fact=>({id:x.id,kind,name:x.name,code:x.id,state:x.state,label:states[x.state].label,tone:states[x.state].tone,owner:x.owner??unowned,due:x.due?short(x.due):unset})
   return [{id:loose,kind:'Milestone',name:str('Workbench.PlanAndWork.Unassigned'),code:'',state:'Planned',label:'',tone:'Quiet',owner:'',due:''},...model.milestones.map(x=>of('Milestone',x)),...model.objectives.map(x=>of('Objective',x)),...model.tasks.map(x=>of('Task',x))]
  }},
  subject:{type:'Fact?',get:({facts,selectedId}:Scope)=>selectedId===loose?undefined:facts.find(x=>x.id===selectedId)},
  shown:{type:'Task[]',note:'条件に合うタスク',get:({model,terms:{query,milestone,objective,state:at}}:Scope)=>{
   const q=query.trim().toLowerCase(),goal=(t:Task)=>model.objectives.find(x=>x.id===t.objective)
   return model.tasks.filter(t=>(!q||(t.id+' '+t.name+' '+(goal(t)?.name??'')).toLowerCase().includes(q))&&(!milestone||goal(t)?.milestone===milestone)&&(!objective||t.objective===objective)&&(!at||t.state===at))
  }},
  tree:{type:'Tree.TreeNode[]',get:({model,shown,filtered}:Scope)=>{
   const goals=(milestone:string|undefined)=>model.objectives.filter(x=>x.milestone===milestone).flatMap(x=>{const children=shown.filter(t=>t.objective===x.id).map(t=>({id:t.id,label:t.name}));return filtered&&!children.length?[]:[{id:x.id,label:x.name,...(children.length?{children}:{})}]}),
    others=[...goals(undefined),...shown.filter(t=>!t.objective).map(t=>({id:t.id,label:t.name}))]
   return [...model.milestones.flatMap(x=>{const children=goals(x.id);return filtered&&!children.length?[]:[{id:x.id,label:x.name,...(children.length?{children}:{})}]}),...others.length?[{id:loose,label:loose,children:others}]:[]]
  }},
  expanded:{type:'text[]',note:'開いている対象。絞り込んでいる間は、合うタスクを隠さないようすべて開く',get:({facts,closed,filtered}:Scope)=>facts.filter(x=>x.kind!=='Task'&&(filtered||!closed.includes(x.id))).map(x=>x.id)},
  dated:{type:'Timeline.TimelineItem[]',get:({tree,model}:Scope)=>{
   const span=(start:string|undefined,due:string|undefined)=>({...(start?{start:day(start)}:{}),...(due?{end:day(due)}:{})}),
    leaf=(id:string)=>{const t=model.tasks.find(x=>x.id===id);return t?span(t.start,t.due):span(undefined,model.objectives.find(x=>x.id===id)?.due)}
   return tree.map(m=>({id:m.id,label:m.label,...(m.id===loose?{}:{milestone:true,...span(undefined,model.milestones.find(x=>x.id===m.id)?.due)}),children:(m.children??[]).map(o=>({id:o.id,label:o.label,...leaf(o.id),...(o.children?{children:o.children.map(t=>({id:t.id,label:t.label,...leaf(t.id)}))}:{})}))}))
  }},
  today:{type:'number',get:({model}:Scope)=>day(model.today)},
  lanes:{type:'Lane[]',get:({shown,model}:Scope)=>lanes.map(l=>({id:l.id,title:l.title,cards:shown.filter(t=>states[t.state].lane===l.id).map(t=>({id:t.id,name:t.name,
   meta:str('Workbench.PlanAndWork.CardMeta',{owner:t.owner??unowned,due:t.due?short(t.due):unset}),
   ...(t.decision?.state==='Open'?{attention:states.Waiting.label}:t.decision?.state==='Saved'?{attention:str('Workbench.PlanAndWork.Decision.Saved')}:t.state==='Untried'&&t.requires.some(id=>model.tasks.find(x=>x.id===id)?.state!=='Done')?{attention:str('Workbench.PlanAndWork.Lane.Blocked')}:{})}))}))},
  nodes:{type:'Fact[]',note:'依存関係の図に置くタスク。依存のないタスクは置かない',get:({shown,facts,model}:Scope)=>{
   const linked=new Set(model.tasks.flatMap(t=>t.requires.length?[t.id,...t.requires]:[]))
   return facts.filter(x=>linked.has(x.id)&&shown.some(t=>t.id===x.id))
  }},
  links:{type:'Dependency.DependencyLink[]',get:({nodes:list,model}:Scope)=>model.tasks.flatMap(t=>t.requires.filter(id=>list.some(x=>x.id===id)&&list.some(x=>x.id===t.id)).map(from=>({from,to:t.id})))},
  linked:{type:'text?',get:({nodes:list,selectedId}:Scope)=>list.some(x=>x.id===selectedId)?selectedId:undefined},
  children1:{type:'Fact[]',note:'選んだ対象のすぐ下の対象',get:({facts,model,selectedId}:Scope)=>facts.filter(x=>x.kind==='Objective'?model.objectives.some(o=>o.id===x.id&&o.milestone===selectedId):x.kind==='Task'&&model.tasks.some(t=>t.id===x.id&&t.objective===selectedId))},
  parents:{type:'Fact[]',get:({facts,objective,task}:Scope)=>{const id=task?.objective??objective?.milestone;return facts.filter(x=>x.id===id)}},
  requires:{type:'Fact[]',get:({facts,task}:Scope)=>facts.filter(x=>task?.requires.includes(x.id))},
  related:{type:'Fact[]',get:({facts,task}:Scope)=>facts.filter(x=>task?.related.includes(x.id))},
  blocked:{type:'boolean',get:({requires}:Scope)=>requires.some(x=>x.state!=='Done')},
  unfinished:{type:'number',note:'選んだ対象の中の、終わっていないタスク',get:({model,selectedId,milestone}:Scope)=>{
   const goals=milestone?model.objectives.filter(x=>x.milestone===milestone.id).map(x=>x.id):[selectedId]
   return model.tasks.filter(t=>(t.id===selectedId||t.objective&&goals.includes(t.objective))&&t.state!=='Done'&&t.state!=='Cancelled').length
  }},
  past:{type:'str?',note:'前の期限と理由',get:({milestone,objective,task}:Scope)=>{const p=(milestone??objective??task)?.past.at(-1);return p&&str('Workbench.PlanAndWork.Past',{due:short(p.due),reason:p.reason})}},
  settled:{type:'boolean',note:'終わっていて、期限を変えられないか',get:({subject}:Scope)=>!!subject&&['Done','Cancelled','Accepted'].includes(subject.state)},
  revisable:{type:'boolean',note:'定義を変えられるか。実行中と、終わった後は変えられない',get:({subject}:Scope)=>!!subject&&subject.kind!=='Milestone'&&['Planned','Untried','Paused','Failed','Returned'].includes(subject.state)},
  decision:{type:'Decision?',get:({task}:Scope)=>task?.decision},
  savedOption:{type:'text',get:({decision:d}:Scope)=>d?.options.find(x=>x.id===d.option)?.label??''},
  kept:{type:'Draft',note:'書きかけがないときの回答。保存済みなら、保存した内容',get:({decision:d,selectedId,model}:Scope)=>({id:selectedId,basis:d?.attempt??'',revision:model.revision,option:d?.option??'',reason:d?.reason??''})},
  begun:{type:'Draft?',note:'いまの判断への、書きかけの回答',get:({drafts,kept}:Scope)=>drafts.find(x=>x.id===kept.id&&x.basis===kept.basis)},
  stale:{type:'Draft?',note:'前の試行の判断へ書きかけた回答。いまの判断には使わない',get:({drafts,kept}:Scope)=>drafts.find(x=>x.id===kept.id&&x.basis!==kept.basis)},
  draft:{type:'Draft',get:({begun,kept}:Scope)=>begun??kept},
  picked:{type:'text|empty',get:({draft}:Scope)=>draft.option||null},
  rewriting:{type:'boolean',note:'保存した回答を直しているか。書きかけが残っていれば、直している途中とする',get:({editing,selectedId,decision,begun}:Scope)=>decision?.state==='Saved'&&(editing===selectedId||!!begun)},
  answering:{type:'boolean',note:'回答を書く欄を出すか',get:({decision:d,rewriting}:Scope)=>d?.state==='Open'||d?.state==='Saved'&&rewriting},
  unanswered:{type:'boolean',get:({checked,selectedId,draft}:Scope)=>checked===selectedId&&!draft.option},
  unmet:{type:'boolean',get:({objective}:Scope)=>!!objective?.criteria.some(x=>x.result!=='Met')},
  attemptRows:{type:'AttemptRow[]',get:({task}:Scope)=>(task?.attempts??[]).map((a:Attempt)=>({id:a.id,label:states[a.state].label,tone:states[a.state].tone,time:a.started+(a.ended?' – '+a.ended:''),outcome:a.outcome,measures:a.measures,roles:a.roles,evidence:a.evidence}))},
  openAttempts:{type:'text[]',note:'開いている試行。新しく指された試行を先に開き、指定がなければ最新の試行から始める',get:({opened,task,arrival,fresh}:Scope)=>{
   const mine=opened.find(x=>x.task===task?.id),aimed=arrival?.item===task?.id&&arrival?.part?.startsWith('attempt:')?arrival.part.slice(8):undefined
   if(fresh&&aimed)return [aimed]
   return mine?.attempts??(task?.attempts.slice(0,1).map(x=>x.id)??[])
  }},
  pending:{type:'Request[]',get:({model,selectedId}:Scope)=>model.requests.filter(x=>x.target===selectedId)},
  waiting:{type:'boolean',note:'結果が分からない依頼があり、同じ対象への操作を止めているか',get:({pending}:Scope)=>!!pending.length},
  made:{type:'Request[]',note:'まだ番号のない、作成の依頼',get:({model,sent}:Scope)=>model.requests.filter(x=>!x.target&&x.id!==sent)},
  formUnsure:{type:'boolean',note:'対話の保存の結果が分からないか',get:({model,sent}:Scope)=>model.requests.some(x=>x.id===sent)},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象のない依頼の結果',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined},
  outcome:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  parentHere:{type:'text',note:'作るときに、最初に選んでおく所属先',get:({objective,task}:Scope)=>objective?.id??task?.objective??''},
  filled:{type:'Input',note:'選んだ対象の、いまの内容。編集と期限の対話の最初の値',get:({milestone,objective,task,subject}:Scope):Input=>{
   const at=milestone??objective??task
   return {kind:subject?.kind??'',name:at?.name??'',parent:task?.objective??objective?.milestone??'',owner:at?.owner??'',due:at?.due??'',definition:task?.definition??objective?.summary??'',criteria:objective?.criteria.map(x=>x.text).join('\n')??'',reason:''}
  }},
  parentOptions:{type:'Choice[]',get:({model,input}:Scope)=>[{id:'',label:str('Standard.State.None')},...(input.kind==='Objective'?model.milestones:model.objectives).map(x=>({id:x.id,label:x.name}))]},
  nameMissing:{type:'boolean',get:({formChecked,input}:Scope)=>formChecked&&!input.name.trim()},
  criteriaMissing:{type:'boolean',note:'目標に、受入条件が一つもないか',get:({formChecked,form,input}:Scope)=>formChecked&&form!=='due'&&input.kind==='Objective'&&!linesOf(input.criteria).length},
  dueMissing:{type:'boolean',get:({formChecked,form,input}:Scope)=>formChecked&&form==='due'&&!input.due},
  milestoneOptions:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.PlanAndWork.All')},...model.milestones.map(x=>({id:x.id,label:x.name}))]},
  objectiveOptions:{type:'Choice[]',get:({model,terms}:Scope)=>[{id:'',label:str('Workbench.PlanAndWork.All')},...model.objectives.filter(x=>!terms.milestone||x.milestone===terms.milestone).map(x=>({id:x.id,label:x.name}))]},
  stateOptions:{type:'Choice[]',get:()=>[{id:'',label:str('Workbench.PlanAndWork.All')},...(Object.keys(states) as WorkState[]).filter(x=>states[x].lane).map(x=>({id:x,label:states[x].label}))]},
  written:{type:'boolean',note:'対話に、書きかけの入力があるか',get:({form,input,inputBase}:Scope)=>!!form&&!same(input,inputBase)}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'実行・回答・受入・作成・編集・期限の要求。反映を確かめたら Done、断ったら Refused、結果が分からなければ Unknown を返し、model.requests に加える。編集の間に版が進んで断るときは、理由に、欄を閉じて開き直すと最新の内容から書き直せることを含める'},
  refresh:{returns:'boolean',note:'最新の値を取り直す要求。取り直せたら true'},
  open:{args:['Reference'],note:'根拠・成果物・証拠の、記録がある画面へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'表示と選択中の対象を添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  changeView:{args:['text'],run:({setView}:Methods,to:string)=>{const at=views.find(x=>x.id===to);if(at)setView(at.id)}},
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  showPath:{args:['boolean'],run:({setPath}:Methods,on:boolean)=>setPath(on)},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  choose:{args:['text'],run:({keep,facts,closed,setClosed}:Methods,id:string)=>{
   if(id===loose)setClosed(closed.includes(id)?closed.filter(x=>x!==id):[...closed,id])
   else if(facts.some(x=>x.id===id))keep(id,1)
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,keep,afterUpdate,children}:Methods,step:number)=>{keep(selectedId,step>0?1:0);if(step<=0)afterUpdate(()=>(children.Hierarchy??children.Schedule??children.Lanes??children.Links)?.focus())}},
  search:{args:['TermPart','text'],run:({arrival,terms,setGiven}:Methods,part:'query'|'milestone'|'objective'|'state',value:string)=>setGiven({...terms,turn:arrival?.turn??0,[part]:value,...(part==='milestone'?{objective:''}:{})})},
  clearTerms:{run:({arrival,setGiven}:Methods)=>setGiven({...empty,turn:arrival?.turn??0})},
  expand:{args:['text[]'],run:({facts,setClosed}:Methods,open:readonly string[])=>setClosed(facts.filter(x=>x.kind!=='Task'&&!open.includes(x.id)).map(x=>x.id))},
  toggleLane:{args:['text'],run:({openLanes,setOpenLanes}:Methods,id:string)=>setOpenLanes(openLanes.includes(id)?openLanes.filter(x=>x!==id):[...openLanes,id])},
  openAttempt:{args:['text[]'],run:({opened,task,keep,setOpened}:Methods,attempts:readonly string[])=>{if(!task)return;keep(task.id,1);setOpened([...opened.filter(x=>x.task!==task.id),{task:task.id,attempts}])}},
  showAttempt:{args:['text'],run:({openAttempts,openAttempt,afterUpdate,reveal,children}:Methods,id:string)=>{openAttempt([...new Set([...openAttempts,id])]);reveal('Second');afterUpdate(()=>children.TaskSections?.visit('attempts'))}},
  leave:{args:['Reference'],note:'証拠などから離れる前に、いまの選択を覚える。戻ると、同じ対象・同じ試行から続ける',run:({selectedId,keep,setOpened,opened,task,openAttempts,setLeft,open}:Methods,to:Reference)=>{
   keep(selectedId,1);setLeft({target:selectedId,item:to.item})
   if(task)setOpened([...opened.filter(x=>x.task!==task.id),{task:task.id,attempts:openAttempts}])
   open(to)
  }},
  run:{args:['Command'],returns:'boolean',note:'要求を頼み、答えのとおりに示す。結果が分からない依頼は、置く側が model.requests で渡す',run:({execute,objective,waiting,selectedId,setResult,afterUpdate,reveal,children}:Methods,command:Command)=>{
   if(waiting)return false
   const r=execute(command);setResult(r.status==='Unknown'?undefined:{target:selectedId,text:r.text})
   // 押した操作が消えるため、結果のある節か、入れ替わった操作へ焦点を移す。
   if(r.status==='Done'&&objective&&(command.do==='start'||command.do==='pause'||command.do==='resume')){reveal('Second');afterUpdate(()=>(children.PauseObjective??children.ResumeObjective)?.focus())}
   if(r.status!=='Refused'&&(command.do==='answer'||command.do==='apply'||command.do==='start'||command.do==='cancel')){reveal('Second');afterUpdate(()=>children.TaskSections?.visit('execution'))}
   if(r.status==='Unknown'&&objective&&command.do!=='accept'){reveal('Second');afterUpdate(()=>children.Detail?.focus())}
   if(r.status!=='Refused'&&command.do==='accept'){reveal('Second');afterUpdate(()=>children.ObjectiveSections?.visit('criteria'))}
   return r.status==='Done'
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。対話から出した依頼だけで対話を閉じ、ほかの依頼は結果だけを示す',run:({execute,model,selectedId,sent,setSent,setForm,setFormFailure,setResult,keep,afterUpdate,reveal,children}:Methods,id:string)=>{
   const at=model.requests.find(x=>x.id===id)?.target,r=execute({do:'inquire',request:id}),mine=id===sent
   if(r.status==='Unknown'){if(!mine)setResult({target:at?selectedId:'',text:str('Workbench.Shared.StillUnsure')});return}
   if(!mine){setResult({target:at?selectedId:'',text:r.text});reveal(at?'Second':'First');afterUpdate(()=>(at?children.Detail:children.Hierarchy??children.Schedule??children.Lanes??children.Links)?.focus());return}
   setSent(undefined)
   if(r.status==='Refused'){setFormFailure(r.text);return}
   setForm(undefined);const to=r.created??selectedId;keep(to,1);setResult({target:to,text:r.text})
  }},
  askCancel:{run:({subject,model,ask}:Methods)=>{if(subject)ask('CancelRun',{target:subject.id,revision:model.revision,running:subject.state==='Running'})}},
  write:{args:['Draft'],note:'保存した内容と同じになったら、書きかけとして残さない',run:({drafts,kept,setDrafts}:Methods,d:Draft)=>setDrafts([...drafts.filter(x=>x.id!==d.id||x.basis!==d.basis),...d.option===kept.option&&d.reason===kept.reason?[]:[d]])},
  answer:{args:['text'],run:({draft,write}:Methods,option:string)=>write({...draft,option})},
  explain:{args:['text'],run:({draft,write}:Methods,reason:string)=>write({...draft,reason})},
  rewrite:{note:'保存した回答を直す欄を出す。書きかけがあれば、続きから直す',run:({selectedId,setEditing,afterUpdate,reveal,children}:Methods)=>{setEditing(selectedId);reveal('Second');afterUpdate(()=>children.TaskSections?.visit('execution'))}},
  dropDraft:{run:({drafts,kept,setDrafts,setEditing}:Methods)=>{setDrafts(drafts.filter(x=>x.id!==kept.id||x.basis!==kept.basis));setEditing(undefined)}},
  dropStale:{run:({drafts,kept,setDrafts}:Methods)=>setDrafts(drafts.filter(x=>x.id!==kept.id||x.basis===kept.basis))},
  saveAnswer:{note:'回答の保存か、受入の判断。できたときだけ、下書きを消す。受入の判断を書いている間に計画が更新されたら、読み直してもらい、もう一度確定したときに送る',run:({draft,objective,model,unmet,setChecked,setResult,write,run,dropDraft}:Methods)=>{
   if(objective&&draft.option==='Accept'&&unmet)return
   if(!draft.option){setChecked(draft.id);return}
   setChecked(undefined)
   if(objective&&draft.revision!==model.revision){write({...draft,revision:model.revision});setResult({target:draft.id,text:str('Workbench.PlanAndWork.Acceptance.Moved')});return}
   if(run(objective?{do:'accept',target:draft.id,verdict:draft.option,reason:draft.reason,revision:draft.revision}:{do:'answer',target:draft.id,attempt:draft.basis,option:draft.option,reason:draft.reason}))dropDraft()
  }},
  openForm:{args:['FormMode'],run:({filled,parentHere,model,setSeen,setForm,setInput,setInputBase,setFormChecked,setFormFailure,setSent}:Methods,mode:'create'|'edit'|'due')=>{
   const to:Input=mode==='create'?{...blankInput,parent:parentHere}:filled
   setSeen(model.revision);setForm(mode);setInput(to);setInputBase(to);setFormChecked(false);setFormFailure(undefined);setSent(undefined)
  }},
  fill:{args:['FormPart','text'],run:({input,setInput}:Methods,part:keyof Input,value:string)=>setInput({...input,[part]:value,...(part==='kind'?{parent:''}:{})})},
  closeForm:{run:({written,setForm,setSent,ask}:Methods)=>{if(written)ask('DiscardForm');else{setForm(undefined);setSent(undefined)}}},
  saveForm:{run:({form:f,input:x,seen,objective,formUnsure,setSent,execute,setFormChecked,setFormFailure,setResult,setForm,keep,selectedId}:Methods)=>{
   if(!f||formUnsure)return
   setFormChecked(true);setFormFailure(undefined)
   if(f==='due'?!x.due:!x.name.trim()||x.kind==='Objective'&&!linesOf(x.criteria).length)return
   const criteria=linesOf(x.criteria).map(text=>objective?.criteria.find(c=>f==='edit'&&c.text===text)??{text,result:'Unknown' as const,note:'まだ確かめていません'})
   const r=execute(f==='due'?{do:'reschedule',target:selectedId,due:x.due,reason:x.reason,revision:seen}:{do:'save',...(f==='edit'?{id:selectedId}:{}),kind:x.kind,name:x.name.trim(),...(x.parent?{parent:x.parent}:{}),...(x.owner.trim()?{owner:x.owner.trim()}:{}),...(x.due?{due:x.due}:{}),definition:x.definition,...(x.kind==='Objective'?{criteria}:{}),revision:seen})
   if(r.status==='Refused'){setFormFailure(r.text);return}
   if(r.status==='Unknown'){setSent(r.request);return}
   setForm(undefined)
   const id=r.created??selectedId
   keep(id,1);setResult({target:id,text:r.text})
  }},
  detachView:{note:'入力と確認は渡さない',run:({view,selectedId,detach}:Methods)=>detach([{key:'state',value:view},...selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh,selectedId,setResult}:Methods)=>{const ok=refresh();setResult({target:selectedId,text:ok?str('Workbench.PlanAndWork.Refreshed'):str('Workbench.PlanAndWork.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す。部分を指して開いたときはその節へ、参照先から戻ったときは進んだ行へ移す',run:({arrival,fresh,left,selectedId,task,milestone,objective,narrow,step,children,sides}:Methods)=>{
   const part=fresh?arrival?.part:undefined,at=!fresh&&left?.target===selectedId?left.item:undefined,
    row=(list:readonly Readonly<{to:Reference}>[]|undefined)=>at===undefined||!list?-1:list.findIndex(x=>x.to.item===at)
   if(row(task?.products)>=0&&children.Products?.focus(row(task?.products)))return
   if(row(milestone?.evidence)>=0&&children.MilestoneEvidence?.focus(row(milestone?.evidence)))return
   if(row(objective?.evidence)>=0&&children.CriteriaEvidence?.focus(row(objective?.evidence)))return
   if(part?.startsWith('attempt:')&&children.TaskSections){children.TaskSections.visit('attempts');return}
   if(part==='decision'&&children.TaskSections){children.TaskSections.visit('execution');return}
   if(part==='acceptance'&&children.ObjectiveSections){children.ObjectiveSections.visit('criteria');return}
   ;((narrow?!step:sides==='First')?children.Hierarchy??children.Schedule??children.Lanes??children.Links:children.Detail)?.focus()
  }}
 },
 guards:{LeaveGuard:{when:({drafts,written}:Scope)=>drafts.length>0||written,ask:'LeaveWithInput',args:({drafts,written}:Scope)=>({answers:[...new Set(drafts.map(x=>x.id))],form:written})}},
 asking:{resets:['memoryId']},
 messages:{
  CancelRun:{key:'K007',note:'動いている試行を取り消す前',args:{target:'text',revision:'text',running:'boolean'},events:asked,
   confirm:({run}:Methods,{target,revision}:Asked<'CancelRun'>)=>run({do:'cancel',target,revision}),
   priority:'Normal',composition:confirm(str('Workbench.PlanAndWork.Message.Cancel'),choose('args.running',str('Workbench.PlanAndWork.Message.CancelLoss',{target:bind('args.target')}),str('Workbench.PlanAndWork.Message.CancelQueued',{target:bind('args.target')})),str('Workbench.PlanAndWork.Run.Cancel'))},
  DiscardForm:{key:'K012',note:'作成・編集・期限の対話を、入力を残したまま閉じる前',events:asked,
   confirm:({setForm,setSent}:Methods)=>{setForm(undefined);setSent(undefined)},
   priority:'Normal',composition:confirm(str('Workbench.PlanAndWork.Message.Discard'),str('Workbench.PlanAndWork.Message.DiscardLoss'),str('Standard.Action.Discard'))},
  LeaveWithInput:{key:'K009',note:'未保存の回答・入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose',answers:'text[]',form:'boolean'},events:asked,priority:'Normal',composition:confirm(str('Workbench.PlanAndWork.Message.Leave'),
   choose('args.form',choose(equals('args.answers.length',0),str('Workbench.PlanAndWork.Message.LeaveForm'),str('Workbench.PlanAndWork.Message.LeaveBoth',{ids:bind('args.answers')})),str('Workbench.PlanAndWork.Message.LeaveAnswers',{ids:bind('args.answers')})),
   choose(equals('args.purpose','SignOut'),str('Workbench.PlanAndWork.Message.SignOut'),str('Workbench.PlanAndWork.Message.Go')))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),panel:{name:'PlanView',value:bind('view')}},slots:{
   title:[text('Title','HeadingLarge',str('Workbench.Function.Plan'),{lines:'Keep'})],
   views:[{part:'Views',of:'Tabs.Primary',props:{label:str('Workbench.PlanAndWork.View.Label'),options:views,value:bind('view'),onChange:event('changeView'),panel:'PlanView'}}],
   actions:[frame('Tools',{...row,Gap:'L3'},[
    when(present('origin'),button('Back',bind('origin'),event('goBack'))),
    when(all(ready,editable),button('Create',str('Workbench.PlanAndWork.Create'),event('openForm','create'))),
    iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('update')),
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.PlanAndWork.List'),second:str('Workbench.PlanAndWork.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,any(wide,equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.PlanAndWork.Search'),keepClear:true,value:bind('terms.query'),onChange:event('search','query',raised()),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('model.tasks.length')},children:[
    {part:'ByMilestone',of:'Select.Compact',props:{label:str('Workbench.PlanAndWork.Kind.Milestone'),value:bind('terms.milestone'),options:bind('milestoneOptions'),onChange:event('search','milestone',raised())}},
    {part:'ByObjective',of:'Select.Compact',props:{label:str('Workbench.PlanAndWork.Kind.Objective'),value:bind('terms.objective'),options:bind('objectiveOptions'),onChange:event('search','objective',raised())}},
    {part:'ByState',of:'Select.Compact',props:{label:str('Workbench.PlanAndWork.Column.State'),value:bind('terms.state'),options:bind('stateOptions'),onChange:event('search','state',raised())}},
    when(equals('view','dependency'),{part:'PathOnly',of:'Button.Toggle',props:{pressed:bind('path'),onPressedChange:event('showPath',raised())},children:[words(str('Workbench.PlanAndWork.PathOnly'))]})
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.PlanAndWork.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.PlanAndWork.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[
     frame('Listing',{WidthMode:'Fill',HeightMode:'Fill'},[notices,...[views4('Hierarchy',hierarchy),views4('Schedule',schedule),views4('Board',board),views4('Dependency',dependency)].map((x,i)=>({...x,part:['HierarchyPane','SchedulePane','BoardPane','DependencyPane'][i]!}))]),
     detail
    ]},
    when(not(ready),state('Unread',choose(equals('model.status','Loading'),'Loading',choose(equals('model.status','Failure'),'Failure','Denied')),
     choose(equals('model.status','Loading'),str('Workbench.PlanAndWork.Loading'),choose(equals('model.status','Failure'),str('Workbench.PlanAndWork.Failure'),str('Workbench.PlanAndWork.NoPermission'))),
     choose(equals('model.status','Loading'),undefined,str('Workbench.PlanAndWork.UnreadAdvice'))))
   ]
  }},
  formDialog,
  messages()
 ]}
} satisfies ScreenDefinition
