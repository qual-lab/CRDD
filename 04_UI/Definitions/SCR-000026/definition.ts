import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Action,Choice,EntryKind,Input,Model,Moment,Reference,Report,Terms,Topic,TopicState,TopicsMethods as Methods,TopicsScope as Scope} from '@ui/Workbench/screens/SCR-000026'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
const line={...row,WidthMode:'Fill',Justify:'SpaceBetween'}
const stack={WidthMode:'Fill',Gap:'L4'}
const when=(test:Test,placed:Placed):Placed=>({...placed,when:test})
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const paragraph=(id:string,value:Value):Placed=>text(id,'BodyMedium',value,{role:'Paragraph',lines:'Written'})
const secondary=(id:string,value:Value):Placed=>text(id,'BodySmall',value,{tone:'Secondary'})
const strong=(id:string,value:Value):Placed=>text(id,'BodyLarge',value,{role:'Strong',weight:'Bold'})
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const badge=(id:string,label:Value,tone:Value,variant='Dot'):Placed=>({part:id,of:'Badge.'+variant,props:{tone},children:[words(label)]})
const identifier=(id:string,value:Value,variant='Primary'):Placed=>({part:id,of:'Identifier.'+variant,props:{value}})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>{
 const {error,description,...rest}=props
 return {part:id+'Field',of:'FormField.Primary',props:{label,required,...(error===undefined?{}:{error}),...(description===undefined?{}:{description})},children:[{part:id,of,props:{label,...(required?{required:true}:{}),...rest}}]}
}
const listOf=(id:string,label:Value,of:string,empty:Value,item:Box,trailing?:readonly Placed[]):Placed=>({part:id,of:'List.Primary',props:{label},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'ListItem.Primary',each:{of:bind(of),as:'x',key:bind('x.id')},props:item,...(trailing?{slots:{trailing}}:{})}]
}})
const sections=(id:string,label:Value,identity:Value,list:readonly Readonly<{id:string;title:Str;content:readonly Placed[]}>[]):Placed=>({part:id,of:'SectionNavigation.Primary',identity,appearance:{Container:{HeightMode:'Fill'},Content:{HeightMode:'Fill'}},props:{label,sections:list.map(x=>({id:x.id,title:x.title,content:nodes(frame(id+x.id,{Gap:'L6',WidthMode:'Fill'},x.content))}))}})
const bare={Content:{Container:{Scroll:'None',PaddingBlock:'None',PaddingInline:'None',Gap:'None'}}}
const back:Placed=when(present('origin'),button('Back',bind('origin'),event('goBack')))
const refresh:Placed=iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('update'))
const unread=(name:Str):Placed=>{
 const loading=equals('model.status','Loading'),failure=equals('model.status','Failure')
 return when(not(equals('model.status','Ready')),state('Unread',choose(loading,'Loading',choose(failure,'Failure','Denied')),
  choose(loading,str('Workbench.Shared.Loading',{name}),choose(failure,str('Workbench.Shared.Failure',{name}),str('Workbench.Shared.NoPermission',{name}))),
  choose(loading,undefined,str('Workbench.Shared.UnreadAdvice'))))
}
const asked={confirm:{note:'確定'},cancel:{note:'取消。閉じる・Esc も同じ'}}
const confirm=(title:Value,loss:Value,action:Value,variant='Danger',more:readonly Placed[]=[]):Placed=>({part:'Dialog',of:'Dialog.Primary',props:{title,cancel:event('cancel')},children:[
 text('Loss','BodyMedium',loss,{role:'Paragraph'}),...more,frame('Actions',{...row,PaddingBlockStart:'L6'},[button('Cancel',str('Standard.Action.Cancel'),event('cancel')),button('Run',action,event('confirm'),undefined,variant)])
]})
const discard=(loss:Value):Placed=>confirm(str('Workbench.Shared.Discard'),loss,str('Standard.Action.Discard'))
const leave=(loss:Value):Placed=>confirm(str('Workbench.Shared.Leave'),loss,choose(equals('args.purpose','SignOut'),str('Workbench.Shared.SignOut'),str('Workbench.Shared.Go')))
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const requests=(id:string,of:string,inquire:string,more:readonly Placed[]=[]):Placed=>({...frame(id,stack,[
 {part:id+'Item',of:'Container.Card',each:{of:bind(of),as:'q',key:bind('q.id')},children:[frame(id+'Body',line,[
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
  button(inquire,str('Workbench.Shared.Inquire'),event('inquire',bind('q.id')))
 ])]},...more
],{role:'Status'}),when:not(equals(of+'.length',0))})
const unsettled=(more:readonly Placed[]=[]):Placed=>requests('Pending','pending','Inquire',more)
const listNotice:Placed={...frame('ListNotices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[
 requests('Made','made','InquireMade'),
 when(present('told'),{...paragraph('ListNotice',bind('told')),props:{role:'Status'}})
]),when:any(present('told'),not(equals('made.length',0)))}
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const states:Readonly<Record<TopicState,Readonly<{label:Str;tone:'Accent'|'Warning'|'Success'|'Quiet'}>>>={
 Open:{label:str('Workbench.Topics.State.Open'),tone:'Accent'},
 Waiting:{label:str('Workbench.Topics.State.Waiting'),tone:'Warning'},
 Decided:{label:str('Workbench.Topics.State.Decided'),tone:'Success'},
 Held:{label:str('Workbench.Topics.State.Held'),tone:'Quiet'}
}
const kinds:Readonly<Record<EntryKind,Str>>={
 News:str('Workbench.Topics.Kind.News'),Discussion:str('Workbench.Topics.Kind.Discussion'),Idea:str('Workbench.Topics.Kind.Idea'),
 Action:str('Workbench.Topics.Kind.Action'),Report:str('Workbench.Topics.Kind.Report'),Decision:str('Workbench.Topics.Kind.Decision')
}
const short=(iso:string)=>{const [,m,d]=iso.split('-');return Number(m)+'/'+Number(d)}
const name=str('Workbench.Function.Topics'),undecided=str('Workbench.Topics.Undecided')
const empty:Terms={turn:0,query:'',owner:'',state:'',order:''}
const blank:Input={title:'',summary:'',owner:'',state:'Open',kind:'Discussion',text:'',reason:'',scope:'',judge:'',link:'',source:'',requester:'',assignee:'',due:'',condition:''}
const same=(a:Input,b:Input)=>(Object.keys(a) as (keyof Input)[]).every(k=>a[k]===b[k])
const progress=(a:Action)=>a.done?str('Workbench.Topics.Progress.Done'):!a.reports.length?str('Workbench.Topics.Progress.None'):a.reports[0]!.ack?str('Workbench.Topics.Progress.Confirmed'):str('Workbench.Topics.Progress.Reported')
/** 選択肢の値を、出所の議題へ直す。 */
const sourceOf=(value:string)=>{const [meeting='',agenda='']=value.split('/');return {meeting,agenda}}
const input=(id:string,label:Str,of:string,key:keyof Input,props:Box={},required=false):Placed=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},required)
/** 空のまま保存しようとした欄の誤り。 */
const missing=(key:string,label:Str):Box=>({invalid:bind('lacks.'+key),error:choose('lacks.'+key,str('Workbench.Shared.Required',{name:label}))})
const editable=bind('model.permitted.write'),closed=not(present('form')),ready=equals('model.status','Ready')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.Topics.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 {part:'Topics',of:'List.Primary',props:{label:str('Workbench.Topics.List')},slots:{
  empty:[state('NoTopics',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.Topics.NoMatch'),str('Workbench.Topics.None')),choose('filtered',str('Workbench.Topics.NoMatchAdvice'),str('Workbench.Topics.NoneAdvice')))],
  children:[{part:'TopicItem',of:'ListItem.Primary',each:{of:bind('rows'),as:'x',key:bind('x.id')},props:{title:bind('x.title'),overline:bind('x.id'),supporting:bind('x.note'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{trailing:[badge('RowState',bind('x.label'),bind('x.tone'))]}}]
 }}
]}
const editor:Placed={part:'Editor',of:'Frame.Primary',when:present('form'),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',bind('formTitle')),
 {group:[
  input('EditTitle',str('Workbench.Topics.Title'),'TextField.Primary','title',missing('title',str('Workbench.Topics.Title')),true),
  input('EditSummary',str('Workbench.Topics.Summary'),'TextArea.Primary','summary',{rows:5}),
  {group:[
   input('EditOwner',str('Workbench.Topics.Owner'),'Select.Primary','owner',{options:bind('people')}),
   input('EditState',str('Workbench.Topics.State'),'Select.Primary','state',{options:bind('stateChoices')})
  ],when:not(equals('topic.state','Waiting'))},
  when(equals('topic.state','Waiting'),secondary('WaitingNote',str('Workbench.Topics.WaitingNote')))
 ],when:equals('form.mode','Edit')},
 {group:[
  when(equals('form.mode','Record'),input('RecordKind',str('Workbench.Topics.Kind'),'Select.Primary','kind',{options:kindChoices()})),
  input('RecordText',str('Workbench.Topics.Text'),'TextArea.Primary','text',{rows:4,...missing('text',str('Workbench.Topics.Text'))},true),
  {group:[
   input('RecordRequester',str('Workbench.Topics.Requester'),'Select.Primary','requester',{options:bind('people')}),
   input('RecordAssignee',str('Workbench.Topics.Assignee'),'Select.Primary','assignee',{options:bind('assignees')}),
   input('RecordDue',str('Workbench.Topics.Due'),'DateField.Date','due'),
   input('RecordCondition',str('Workbench.Topics.Condition'),'TextField.Primary','condition')
  ],when:equals('input.kind','Action')},
  {group:[
   input('RecordReason',str('Workbench.Topics.Reason'),'TextArea.Primary','reason',missing('reason',str('Workbench.Topics.Reason')),true),
   input('RecordScope',str('Workbench.Topics.Scope'),'TextField.Primary','scope',missing('scope',str('Workbench.Topics.Scope')),true),
   input('RecordJudge',str('Workbench.Topics.Judge'),'Select.Primary','judge',{options:bind('people')}),
   input('RecordLink',str('Workbench.Topics.Link'),'Select.Primary','link',{options:bind('linkOptions')}),
   secondary('DecisionNote',str('Workbench.Topics.DecisionNote'))
  ],when:equals('input.kind','Decision')},
  input('RecordSource',str('Workbench.Topics.Source'),'Select.Primary','source',{options:bind('sources')})
 ],when:not(equals('form.mode','Edit'))},
 failure,
 frame('EditorActs',{...row,Justify:'End'},[
  button('CancelEdit',str('Standard.Action.Cancel'),event('askClose')),
  button('SaveEdit',choose(equals('form.mode','Edit'),str('Workbench.Topics.Save'),str('Workbench.Topics.Add')),event('save'),{disabled:bind('unsure')},'Primary')
 ]),
 {group:[
  strong('RecentTitle',str('Workbench.Topics.Recent')),
  {part:'RecentItem',of:'Container.Card',each:{of:bind('recent'),as:'e',key:bind('e.id')},children:[frame('RecentBody',{Gap:'L2'},[secondary('RecentBy',bind('e.head')),paragraph('RecentText',bind('e.text'))])]}
 ],when:not(equals('form.mode','Edit'))}
]}
function kindChoices(){return (['Discussion','News','Idea','Action','Decision'] as const).map(id=>({id,label:kinds[id]}))}
const removal:Placed={group:[
 when(all('model.permitted.remove','removable'),frame('RemoveRow',row,[button('Remove',str('Workbench.Topics.Remove'),event('askRemove'),{disabled:bind('waiting')},'Danger')])),
 when(all('model.permitted.remove',not('removable')),secondary('RemoveNote',str('Workbench.Topics.RemoveNote'))),
 when(not('model.permitted.remove'),secondary('RemoveDenied',str('Workbench.Topics.RemoveDenied')))
]}
const reading:Placed={...sections('TopicSections',str('Workbench.Topics.Sections'),bind('selectedId'),[
 {id:'now',title:str('Workbench.Topics.Section.Now'),content:[paragraph('NowText',bind('topic.summary')),
  pairs('NowPairs',pair('NowOwner',str('Workbench.Topics.Owner'),bind('topic.owner')),pair('NowUpdated',str('Workbench.Topics.Updated'),bind('topic.updated')),pair('NowRevision',str('Workbench.Topics.Revision'),bind('topic.revision'))),
  listOf('LastMeeting',str('Workbench.Topics.LastMeeting'),'lastMeeting',str('Workbench.Topics.NoMeeting'),{title:bind('x.title'),overline:nodes(text('LastMeetingId','BodyMedium',bind('x.id'),{tone:'Muted'})),supporting:bind('x.note'),chevron:true,onSelect:event('leave',bind('x.to'),'now')}),
  {part:'Past',of:'AccordionItem.Primary',when:not(equals('topic.past.length',0)),props:{title:str('Workbench.Topics.Past'),expanded:bind('pastOpen'),onExpandedChange:event('togglePast',raised())},children:[
   {part:'PastItem',of:'Frame.Primary',each:{of:bind('topic.past'),as:'p',key:bind('p.revision')},appearance:{Container:{Gap:'L1',PaddingBlock:'L4',PaddingInline:'L6'}},children:[secondary('PastHead',str('Workbench.Topics.PastHead',{n:bind('p.revision'),title:bind('p.title')})),paragraph('PastText',bind('p.summary'))]}
  ]}]},
 {id:'events',title:str('Workbench.Topics.Section.Events'),content:[
  frame('EventTools',row,[
   {part:'EventKind',of:'Select.Compact',props:{label:str('Workbench.Topics.Kind'),value:bind('kindShown'),options:bind('kindOptions'),onChange:event('showKind',raised())}},
   {part:'EventOrder',of:'Select.Compact',props:{label:str('Workbench.Topics.Order'),value:choose('oldFirst','old','new'),options:[{id:'new',label:str('Workbench.Topics.Order.New')},{id:'old',label:str('Workbench.Topics.Order.Old')}],onChange:event('orderEvents',raised())}},
   secondary('EventCount',str('Workbench.Shared.Count',{count:bind('moments.length')}))
  ]),
  when(equals('moments.length',0),state('NoEvents','Empty',str('Workbench.Topics.NoEvents'))),
  {part:'Moment',of:'Container.Card',each:{of:bind('moments'),as:'e',key:bind('e.id')},children:[frame('MomentBody',{Gap:'L3',WidthMode:'Fill'},[
   frame('MomentHead',line,[frame('MomentNames',row,[badge('MomentKind',bind('e.label'),'Neutral','Outlined'),text('MomentBy','BodyMedium',bind('e.by'),{weight:'Medium'})]),secondary('MomentWhen',bind('e.when'))]),
   paragraph('MomentText',bind('e.text')),
   {...secondary('MomentNote',bind('e.note')),when:present('e.note')},
   frame('MomentLinks',row,[
    {part:'MomentLink',of:'Button.Secondary',each:{of:bind('e.links'),as:'l',key:bind('l.id')},props:{onClick:event('leave',bind('l.to'),'events')},children:[words(bind('l.label'))]}
   ])
  ])]}
 ]},
 {id:'homework',title:str('Workbench.Topics.Section.Homework'),content:[listOf('Homework',str('Workbench.Topics.Section.Homework'),'homework',str('Workbench.Topics.NoHomework'),{title:bind('x.title'),overline:bind('x.label'),supporting:bind('x.note'),chevron:true,onSelect:event('leave',bind('x.to'),'homework')},[badge('HomeworkState',bind('x.state'),bind('x.tone'))])]},
 {id:'decisions',title:str('Workbench.Topics.Section.Decisions'),content:[
  when(equals('decisions.length',0),state('NoDecisions','Empty',str('Workbench.Topics.NoDecisions'))),
  {part:'Decision',of:'Container.Card',each:{of:bind('decisions'),as:'d',key:bind('d.id')},children:[frame('DecisionBody',{Gap:'L4',WidthMode:'Fill'},[
   text('DecisionText','BodyMedium',bind('d.text'),{weight:'Bold',role:'Paragraph'}),
   {...pair('DecisionReason',str('Workbench.Topics.Reason'),bind('d.reason')),when:present('d.reason')},
   pairs('DecisionPairs',{...pair('DecisionScope',str('Workbench.Topics.Scope'),bind('d.scope')),when:present('d.scope')},pair('DecisionBy',str('Workbench.Topics.Judge'),bind('d.judge')),pair('DecisionWhen',str('Workbench.Topics.When'),bind('d.when'))),
   frame('DecisionLinks',row,[{part:'DecisionLink',of:'Button.Secondary',each:{of:bind('d.links'),as:'l',key:bind('l.id')},props:{onClick:event('leave',bind('l.to'),'decisions')},children:[words(bind('l.title'))]}])
  ])]}
 ]},
 {id:'links',title:str('Workbench.Topics.Section.Links'),content:[listOf('Links',str('Workbench.Topics.Section.Links'),'topic.links',str('Workbench.Topics.NoLinks'),{title:bind('x.title'),supporting:nodes(text('LinkId','BodySmall',bind('x.id'),{tone:'Muted'})),chevron:true,onSelect:event('leave',bind('x.to'),'links')})]},
 {id:'care',title:str('Workbench.Topics.Section.Care'),content:[
  paragraph('CareText',str('Workbench.Topics.Care')),
  pairs('CarePairs',pair('CareHomework',str('Workbench.Topics.Care.Homework'),str('Workbench.Shared.Count',{count:bind('homework.length')})),pair('CareDecisions',str('Workbench.Topics.Care.Decisions'),str('Workbench.Shared.Count',{count:bind('decisions.length')})),pair('CareMeetings',str('Workbench.Topics.Care.Meetings'),str('Workbench.Shared.Count',{count:bind('meetingsHere')}))),
  removal
 ]}
]),when:all(present('topic'),closed)}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.Topics.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  frame('DetailNames',row,[{...identifier('DetailId',bind('topic.id'),'Copyable'),when:present('topic')},when(present('topic'),badge('DetailState',bind('stateLabel'),bind('stateTone')))]),
  frame('DetailActs',{...row,Gap:'L3'},[
   {group:[
    when(all(equals('topic.state','Waiting'),equals('topic.owner',bind('model.me'))),button('Decide',str('Workbench.Topics.Decide'),event('openForm','Decide'),{disabled:bind('waiting')},'Primary')),
    button('AddRecord',str('Workbench.Topics.Record'),event('openForm','Record'),{disabled:bind('waiting')}),
    button('Edit',str('Workbench.Topics.Edit'),event('openForm','Edit'),{disabled:bind('waiting')})
   ],when:all(editable,present('topic'),closed)}
  ])
 ]),
 when(present('topic'),text('DetailTitle','HeadingSmall',bind('topic.title'),{role:'Heading2',tone:'Strong'})),
 when(all(not(editable),present('topic')),secondary('ReadOnly',str('Workbench.Shared.ReadOnly'))),
 when(all(editable,equals('topic.state','Waiting'),not(equals('topic.owner',bind('model.me')))),secondary('DecideNote',str('Workbench.Topics.DecideNote',{name:bind('topic.owner')}))),
 unsettled(),outcome,
 when(all('retained',present('topic')),secondary('Retained',str('Workbench.Shared.Retained')))
])]},children:[
 editor,reading,
 when(not(present('topic')),state('NoTopic',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.Topics.Unselected'),str('Workbench.Shared.Missing',{id:bind('selectedId')})),choose(equals('selectedId',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
export default {
 id:'SCR-000026',
 name:'Topics',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  Status:['Loading','Failure','Denied','Ready'],
  // 記録のある画面。part は、その中で見せる部分。
  ReferenceTo:['work','topic','homework','meeting','file','change'],
  Reference:{to:'ReferenceTo',item:'text?',part:'text?'},
  Record:{id:'text',title:'text',to:'Reference'},
  // 記録のもとになった議題。会議の外で生まれたものは持たない。
  Source:{meeting:'text',agenda:'text'},
  Stamp:{by:'text',when:'text',note:'text?'},
  TopicState:Object.keys(states) as TopicState[],
  EntryKind:Object.keys(kinds) as EntryKind[],
  // judge は決めた人（記録した人と違うとき）、link は決定が関わる対象の番号。
  Entry:{id:'text',kind:'EntryKind',text:'text',by:'text',when:'text',source:'Source?',reason:'text?',scope:'text?',judge:'text?',link:'text?'},
  Past:{revision:'number',title:'text',summary:'text'},
  // when・updated・created は MM/DD HH:MM。entries は古い順、past は新しい順。
  Topic:{id:'text',title:'text',summary:'text',owner:'text',state:'TopicState',created:'text',updated:'text',revision:'number',entries:'Entry[]',links:'Record[]',past:'Past[]'},
  // 番号は宿題ごと。ack は依頼者の確認で、この報告だけに付く。
  Report:{id:'text',no:'number',text:'text',by:'text',when:'text',ack:'Stamp?'},
  // due は YYYY-MM-DD。reports は新しい順。
  Action:{id:'text',topic:'text?',text:'text',requester:'text',owner:'text?',due:'text?',condition:'text?',source:'Source?',when:'text',reports:'Report[]',done:'Stamp?'},
  Agenda:{id:'text',title:'text',text:'text'},
  // then は、引き継いだときの宿題の文。いまの宿題が変わっても変えない。
  Carry:{from:'text',action:'text',then:'text'},
  MeetingPast:{revision:'number',title:'text',summary:'text',agenda:'Agenda[]'},
  // held は YYYY-MM-DDTHH:MM。legacy は、移行前の読み取り専用の記録。
  Meeting:{id:'text',title:'text',held:'text',people:'text[]',summary:'text',revision:'number',agenda:'Agenda[]',carry:'Carry[]',past:'MeetingPast[]',legacy:'boolean?'},
  Permission:{write:'boolean',remove:'boolean'},
  // 受け付けたが、結果が分からない依頼。target は対象の番号。作成の依頼は、作るものの種類（topic・action・meeting）。command は頼んだ内容で、結果が分かるまで、対象の値には反映しない。
  Request:{id:'text',target:'text',label:'text',command:'Command'},
  // トピック・宿題・会議は、同じ記録を別の向きから読む。どの画面にも同じ値を渡す。
  Model:{status:'Status',today:'text',me:'text',people:'text[]',topics:'Topic[]',actions:'Action[]',meetings:'Meeting[]',requests:'Request[]',permitted:'Permission'},
  // revision は、書き始めたときの改訂。進んでいたら、置く側が断る。
  Command:[
   {do:['createTopic'],title:'text',summary:'text',owner:'text',state:'text'},
   {do:['editTopic'],id:'text',revision:'number',title:'text',summary:'text',owner:'text',state:'text'},
   {do:['removeTopic','removeMeeting'],id:'text',revision:'number'},
   {do:['record'],topic:'text',kind:'text',text:'text',source:'Source?',reason:'text?',scope:'text?',judge:'text?',link:'text?',closes:'boolean'},
   {do:['addAction'],topic:'text',text:'text',requester:'text',owner:'text?',due:'text?',condition:'text?',source:'Source?'},
   {do:['inquire'],request:'text'},
   {do:['report'],action:'text',text:'text'},{do:['confirm'],action:'text',report:'number',note:'text'},{do:['finish'],action:'text'},
   {do:['createMeeting'],title:'text',held:'text',people:'text[]',summary:'text',agenda:'Agenda[]',carry:'Carry[]'},
   {do:['editMeeting'],id:'text',revision:'number',title:'text',held:'text',people:'text[]',summary:'text',agenda:'Agenda[]',carry:'Carry[]'}
  ],
  OutcomeStatus:['Done','Refused','Unknown'],
  // request は、Unknown のとき model.requests に加えた依頼の番号。
  Outcome:{status:'OutcomeStatus',text:'text',created:'text?',request:'text?'},
  Arrival:{turn:'number',item:'text',part:'text?'},
  Terms:{turn:'number',query:'text',owner:'text',state:'text',order:'text'},
  TermPart:['query','owner','state','order'],
  FormMode:['Edit','Record','Decide'],
  Form:{mode:'FormMode',target:'text',revision:'number'},
  Input:{title:'text',summary:'text',owner:'text',state:'text',kind:'text',text:'text',reason:'text',scope:'text',judge:'text',link:'text',source:'text',requester:'text',assignee:'text',due:'text',condition:'text'},
  Lacks:{title:'boolean',text:'boolean',reason:'boolean',scope:'boolean'},
  InputPart:Object.keys(blank) as (keyof Input)[],
  Row:{id:'text',title:'text',note:'str',label:'str',tone:'Badge.BadgeTone'},
  Jump:{id:'text',label:'str',to:'Reference'},
  Moment:{id:'text',kind:'EntryKind',label:'str',by:'text',when:'text',text:'text',note:'str?',links:'Jump[]'},
  Glance:{id:'text',head:'str',text:'text'},
  Doing:{id:'text',title:'text',label:'str',note:'str',state:'str',tone:'Badge.BadgeTone',to:'Reference'},
  Decided:{id:'text',text:'text',reason:'text?',scope:'text?',judge:'text',when:'text',links:'Record[]'},
  Gathering:{id:'text',title:'text',note:'text',to:'Reference'},
  Result:{target:'text',text:'str'},
  Spot:{id:'text',section:'text',row:'text'},
  Choice:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Model',note:'表示する記録。取得中・取得できない・権限なしも、この値の状態で渡す'},
  arrival:{type:'Arrival?',note:'別の画面から渡された対象。turn が変わったときだけ選び直す。part は、見せる節（events・homework・decisions）'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ対象'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた対象の番号。新しい対象が着くまで、利用者の選択を使う'},
  given:{type:'Terms?',state:true,remember:'memoryId',note:'利用者が決めた条件'},
  spot:{type:'Spot?',state:true,remember:'memoryId',note:'参照先へ移る前に読んでいた節。戻ったときに同じ所から続ける'},
  kindShown:{type:'text',state:true,default:'',remember:'memoryId',note:'経緯で見せる種別'},
  oldFirst:{type:'boolean',state:true,default:false,remember:'memoryId'},
  pastOpen:{type:'boolean',state:true,default:false},
  form:{type:'Form?',state:true,resets:['memoryId'],note:'開いている入力の欄。対象と、書き始めたときの改訂'},
  input:{type:'Input',state:true,initial:()=>blank,resets:['memoryId']},
  inputBase:{type:'Input',state:true,initial:()=>blank,resets:['memoryId'],note:'欄を開いたときの内容。入力があるかを照らす'},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'保存できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの欄から出した、結果が分からない依頼の番号。この依頼の結果だけで、欄を閉じる'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  terms:{type:'Terms',note:'新しい対象が着いたら、その対象を一覧で見失わないよう条件を外す',get:({arrival,given}:Scope)=>given&&given.turn===(arrival?.turn??0)?given:empty},
  filtered:{type:'boolean',get:({terms}:Scope)=>!!(terms.query||terms.owner||terms.state)},
  shown:{type:'Topic[]',note:'条件に合うトピック',get:({model,terms:{query,owner,state:at,order}}:Scope)=>{
   const q=query.trim().toLowerCase()
   return model.topics.filter(t=>(!q||(t.id+' '+t.title+' '+t.summary).toLowerCase().includes(q))&&(!owner||t.owner===owner)&&(!at||t.state===at)).sort((a,b)=>order==='created'?b.created.localeCompare(a.created):b.updated.localeCompare(a.updated))
  }},
  selectedId:{type:'text',note:'選んだ対象。まだ選んでいないときは、一覧の先頭',get:({arrival,fresh,chosenId,shown}:Scope)=>fresh&&arrival?arrival.item:chosenId??shown[0]?.id??''},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  topic:{type:'Topic?',get:({model,selectedId}:Scope)=>model.topics.find(x=>x.id===selectedId)},
  stateLabel:{type:'str?',get:({topic}:Scope)=>topic&&states[topic.state].label},
  stateTone:{type:'Badge.BadgeTone',get:({topic}:Scope)=>topic?states[topic.state].tone:'Quiet'},
  mine:{type:'Action[]',get:({model,selectedId}:Scope)=>model.actions.filter(x=>x.topic===selectedId)},
  met:{type:'Meeting[]',note:'このトピックを扱った会議。新しい順',get:({model,topic,mine}:Scope)=>{
   const ids=new Set([...(topic?.entries??[]).map(x=>x.source?.meeting),...mine.map(x=>x.source?.meeting)])
   return model.meetings.filter(x=>ids.has(x.id)).sort((a,b)=>b.held.localeCompare(a.held))
  }},
  meetingsHere:{type:'number',get:({met}:Scope)=>met.length},
  lastMeeting:{type:'Gathering[]',get:({met}:Scope)=>met.slice(0,1).map(x=>({id:x.id,title:x.title,note:x.held.replace('T',' '),to:{to:'meeting' as const,item:x.id}}))},
  rows:{type:'Row[]',get:({shown,model}:Scope)=>shown.map(t=>({id:t.id,title:t.title,label:states[t.state].label,tone:states[t.state].tone,
   note:str('Workbench.Topics.RowNote',{owner:t.owner,homework:model.actions.filter(a=>a.topic===t.id).length,when:t.updated})}))},
  homework:{type:'Doing[]',get:({mine}:Scope)=>mine.map(a=>({id:a.id,title:a.text,label:str('Workbench.Topics.HomeworkId',{id:a.id}),state:progress(a),tone:a.done?'Success' as const:a.reports[0]&&!a.reports[0].ack?'Warning' as const:'Neutral' as const,
   note:str('Workbench.Topics.Promise',{requester:a.requester,owner:a.owner??undecided,due:a.due?short(a.due):undecided}),to:{to:'homework' as const,item:a.id}}))},
  decisions:{type:'Decided[]',get:({topic}:Scope)=>(topic?.entries??[]).filter(x=>x.kind==='Decision').reverse().map(x=>({id:x.id,text:x.text,...(x.reason?{reason:x.reason}:{}),...(x.scope?{scope:x.scope}:{}),judge:x.judge??x.by,when:x.when,links:(topic?.links??[]).filter(l=>l.id===x.link)}))},
  history:{type:'Moment[]',note:'記録・宿題・報告を合わせた経緯。古い順',get:({topic,mine}:Scope):readonly Moment[]=>{
   const jump=(source:Moment['links'][number]['to']['item'],agenda:string)=>({id:source+agenda,label:str('Workbench.Topics.Jump.Meeting',{meeting:source??'',agenda}),to:{to:'meeting' as const,item:source,part:'agenda:'+agenda}}),
    from=(x:Pick<Action,'source'>)=>x.source?[jump(x.source.meeting,x.source.agenda)]:[],
    toHomework=(a:Action,r?:Report)=>({id:'hw'+a.id,label:str('Workbench.Topics.HomeworkId',{id:a.id}),to:{to:'homework' as const,item:a.id,...(r?{part:'report:'+r.no}:{})}})
   return [...(topic?.entries??[]).map(x=>({id:x.id,kind:x.kind,label:kinds[x.kind],by:x.by,when:x.when,text:x.text,...(x.reason?{note:str('Workbench.Topics.Moment.Reason',{reason:x.reason})}:{}),links:from(x)})),
    ...mine.flatMap(a=>[{id:'a'+a.id,kind:'Action' as const,label:kinds.Action,by:a.requester,when:a.when,text:a.text,links:[toHomework(a),...from(a)]},
     ...a.reports.map(r=>({id:'a'+a.id+'r'+r.no,kind:'Report' as const,label:str('Workbench.Topics.Moment.Report',{no:String(r.no).padStart(2,'0')}),by:r.by,when:r.when,text:r.text,note:r.ack?str('Workbench.Topics.Moment.Confirmed',{by:r.ack.by}):str('Workbench.Topics.Moment.Unconfirmed'),links:[toHomework(a,r)]}))])
   ].sort((x,y)=>x.when.localeCompare(y.when))
  }},
  moments:{type:'Moment[]',get:({history,kindShown,oldFirst}:Scope)=>{const list=history.filter(x=>!kindShown||x.kind===kindShown);return oldFirst?list:list.reverse()}},
  recent:{type:'Glance[]',get:({history}:Scope)=>history.slice(-3).reverse().map(x=>({id:x.id,head:str('Workbench.Topics.Recent.Head',{when:x.when,by:x.by}),text:x.text}))},
  pending:{type:'Request[]',note:'選んだトピックへの依頼。ここから加えた宿題も含む',get:({model,selectedId}:Scope)=>model.requests.filter(x=>x.target===selectedId||x.command.do==='addAction'&&x.command.topic===selectedId)},
  made:{type:'Request[]',note:'まだ対象のない、作成の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='topic')},
  waiting:{type:'boolean',note:'結果が分からない依頼があり、同じ対象への操作を止めているか',get:({pending}:Scope)=>!!pending.length},
  unsure:{type:'boolean',note:'保存の結果が分からないか。二重に記録しないよう、確かめるまで保存できない',get:({waiting}:Scope)=>waiting},
  retained:{type:'boolean',note:'条件から外れたトピックを、詳細に残しているか',get:({topic,shown}:Scope)=>!!topic&&!shown.includes(topic)},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined},
  removable:{type:'boolean',get:({mine,decisions,met}:Scope)=>!mine.length&&!decisions.length&&!met.length},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  formTitle:{type:'str',get:({form}:Scope)=>form?.mode==='Edit'?str('Workbench.Topics.Form.Edit'):form?.mode==='Decide'?str('Workbench.Topics.Decide'):str('Workbench.Topics.Record')},
  lacks:{type:'Lacks',note:'空のまま残っている、必須の欄',get:({checked,input:x,form}:Scope)=>{const written=form?.mode!=='Edit',decision=written&&x.kind==='Decision';return {title:checked&&!written&&!x.title.trim(),text:checked&&written&&!x.text.trim(),reason:checked&&decision&&!x.reason.trim(),scope:checked&&decision&&!x.scope.trim()}}},
  people:{type:'Choice[]',get:({model}:Scope)=>model.people.map(id=>({id,label:id}))},
  assignees:{type:'Choice[]',get:({people}:Scope)=>[{id:'',label:undecided},...people]},
  ownerOptions:{type:'Choice[]',get:({people}:Scope)=>[{id:'',label:str('Workbench.Shared.All')},...people]},
  stateOptions:{type:'Choice[]',get:():readonly Choice[]=>[{id:'',label:str('Workbench.Shared.All')},...(Object.keys(states) as TopicState[]).map(id=>({id,label:states[id].label}))]},
  stateChoices:{type:'Choice[]',note:'編集で選べる状態。決定のないトピックを「決定あり」にはできない',get:({topic,decisions}:Scope)=>(Object.keys(states) as TopicState[]).filter(id=>id!=='Decided'||!!decisions.length||topic?.state==='Decided').map(id=>({id,label:states[id].label}))},
  linkOptions:{type:'Choice[]',get:({topic}:Scope)=>[{id:'',label:str('Standard.State.None')},...(topic?.links??[]).map(x=>({id:x.id,label:x.id+'　'+x.title}))]},
  kindOptions:{type:'Choice[]',get:():readonly Choice[]=>[{id:'',label:str('Workbench.Shared.All')},...(Object.keys(kinds) as EntryKind[]).map(id=>({id,label:kinds[id]}))]},
  sources:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Topics.Outside')},...model.meetings.filter(x=>!x.legacy).flatMap(x=>x.agenda.map(g=>({id:x.id+'/'+g.id,label:x.id+' 議題 '+g.id+'　'+g.title})))]},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({form,input:x,inputBase}:Scope)=>!!form&&!same(x,inputBase)}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'記録・編集・削除の要求。反映を確かめたら Done、断ったら Refused、結果が分からなければ Unknown を返し、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['Reference'],note:'会議・宿題・作業・ファイルの、記録がある画面へ進む要求'},
  switchTo:{args:['text'],note:'宿題の一覧（homework）へ切り替える要求。元の画面へ戻る手がかりは変えない'},
  create:{note:'トピックを新しく作る画面を重ねる要求。選んでいるトピックは渡さない'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'選択中のトピックを添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  changeView:{args:['text'],note:'表示の切替。いま見せている表示を選び直したときは、何も頼まない',run:({switchTo}:Methods,id:string)=>{if(id!=='topics')switchTo(id)}},
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  choose:{args:['text'],note:'別のトピックを選ぶ。書きかけの入力があれば、先に確かめる',run:({selectedId,written,keep,setForm,ask}:Methods,id:string)=>{
   if(id!==selectedId&&written){ask('Discard',{next:id});return}
   if(id!==selectedId)setForm(undefined)
   keep(id,1)
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,shown,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedId,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=shown.findIndex(x=>x.id===selectedId);if(at<0||!children.Topics?.focus(at))children.Listing?.focus()})
  }},
  search:{args:['TermPart','text'],note:'条件を変える。選んでいるトピックは、条件から外れても替えない',run:({arrival,terms,setGiven,selectedId,chosenId,setChosenId}:Methods,part:'query'|'owner'|'state'|'order',value:string)=>{if(chosenId===undefined&&selectedId)setChosenId(selectedId);setGiven({...terms,turn:arrival?.turn??0,[part]:value})}},
  clearTerms:{run:({arrival,terms,setGiven}:Methods)=>setGiven({...empty,order:terms.order,turn:arrival?.turn??0})},
  showKind:{args:['text'],run:({setKindShown}:Methods,id:string)=>setKindShown(id)},
  orderEvents:{args:['text'],run:({setOldFirst}:Methods,id:string)=>setOldFirst(id==='old')},
  togglePast:{args:['boolean'],run:({setPastOpen}:Methods,on:boolean)=>setPastOpen(on)},
  leave:{args:['Reference','text'],note:'参照先へ移る前に、いまの選択と節を覚える',run:({selectedId,keep,setSpot,open}:Methods,to:Reference,section:string)=>{keep(selectedId,1);setSpot({id:selectedId,section,row:to.item??''});open(to)}},
  openForm:{args:['FormMode'],run:({topic,model,selectedId,keep,setForm,setInput,setInputBase,setChecked,setFailure,setSent,setResult,waiting,afterUpdate,reveal,children}:Methods,mode:'Edit'|'Record'|'Decide')=>{
   if(!topic||waiting)return
   const to:Input=mode==='Edit'?{...blank,title:topic.title,summary:topic.summary,owner:topic.owner,state:topic.state}:{...blank,kind:mode==='Decide'?'Decision':'Discussion',requester:model.me,judge:model.me}
   keep(selectedId,1);setForm({mode,target:topic.id,revision:topic.revision});setInput(to);setInputBase(to);setChecked(false);setFailure(undefined);setSent(undefined);setResult(undefined)
   reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  fill:{args:['InputPart','text'],run:({input:x,setInput}:Methods,part:keyof Input,value:string)=>setInput({...x,[part]:value})},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('Discard',{next:''});else close()}},
  close:{note:'入力の欄を閉じ、欄を開いた節へ戻る',run:({form,setForm,setSent,setFailure,afterUpdate,reveal,children}:Methods)=>{
   setForm(undefined);setSent(undefined);setFailure(undefined)
   const section=form?.mode==='Edit'?'now':form?.mode==='Decide'?'decisions':'events'
   reveal('Second');afterUpdate(()=>{if(children.TopicSections)children.TopicSections.visit(section);else (children.Detail??children.Listing)?.focus()})
  }},
  save:{run:({form:f,input:x,unsure,execute,setChecked,setFailure,setSent,setResult,close,setSpot,afterUpdate,reveal,children}:Methods)=>{
   if(!f||unsure)return
   setChecked(true)
   const decision=x.kind==='Decision',from=x.source?{source:sourceOf(x.source)}:{}
   if(f.mode==='Edit'?!x.title.trim():!x.text.trim()||decision&&(!x.reason.trim()||!x.scope.trim()))return
   const r=execute(f.mode==='Edit'?{do:'editTopic',id:f.target,revision:f.revision,title:x.title.trim(),summary:x.summary,owner:x.owner,state:x.state}
    :x.kind==='Action'?{do:'addAction',topic:f.target,text:x.text.trim(),requester:x.requester,...(x.assignee?{owner:x.assignee}:{}),...(x.due?{due:x.due}:{}),...(x.condition.trim()?{condition:x.condition.trim()}:{}),...from}
    :{do:'record',topic:f.target,kind:x.kind,text:x.text.trim(),...from,...(decision?{reason:x.reason.trim(),scope:x.scope.trim(),judge:x.judge,...(x.link?{link:x.link}:{})}:{}),closes:f.mode==='Decide'})
   if(r.status!=='Done'){setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown'){reveal('Second');afterUpdate(()=>children.Editor?.focus())}return}
   const section=f.mode==='Edit'?'now':x.kind==='Action'?'homework':decision?'decisions':'events'
   setResult({target:f.target,text:r.text});setSpot({id:f.target,section,row:''});close()
   reveal('Second');afterUpdate(()=>children.TopicSections?.visit(section))
  }},
  askRemove:{run:({topic,ask}:Methods)=>{if(topic)ask('RemoveTopic',{id:topic.id,title:topic.title,revision:topic.revision})}},
  remove:{args:['text','number'],note:'消した後は、何も選ばず、一覧の側で結果を示す',run:({execute,setResult,setChosenId,setChosenStep,arrival,setTaken,waiting,afterUpdate,children,reveal}:Methods,id:string,revision:number)=>{
   if(waiting)return
   const r=execute({do:'removeTopic',id,revision})
   if(r.status!=='Done'){setResult({target:id,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});return}
   setChosenId('');setChosenStep(0);setTaken(arrival?.turn);setResult({target:'',text:r.text})
   reveal('First');afterUpdate(()=>children.Listing?.focus())
  }},
  detachView:{note:'入力と確認は渡さない',run:({selectedId,detach}:Methods)=>detach([...selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの欄から出した依頼だけで欄を閉じ、ほかの依頼は結果だけを示す',run:({model,execute,selectedId,sent,setSent,setFailure,setResult,close,afterUpdate,reveal,children}:Methods,id:string)=>{
   const made=model.requests.find(x=>x.id===id)?.target==='topic',r=execute({do:'inquire',request:id})
   setResult({target:made&&id!==sent?'':selectedId,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text})
   if(r.status!=='Unknown'){reveal(made&&id!==sent?'First':'Second');afterUpdate(()=>(made&&id!==sent?children.Listing:children.Editor??children.Detail)?.focus())}
   if(id!==sent||r.status==='Unknown')return
   setSent(undefined)
   if(r.status==='Done')close();else setFailure(r.text)
  }},
  focus:{public:true,note:'内容へ焦点を移す。部分を指して開いたときと、参照先から戻ったときは、その節か、進んだ行へ移す',run:({arrival,fresh,spot,selectedId,homework,topic,narrow,step,children,sides}:Methods)=>{
   const section=fresh?arrival?.part:spot?.id===selectedId?spot.section:undefined,
    row=fresh||!section?-1:(section==='homework'?homework:section==='links'?topic?.links??[]:[]).findIndex(x=>x.to.item===spot?.row)
   if(row>=0&&(section==='homework'?children.Homework:children.Links)?.focus(row))return
   if(section&&children.TopicSections)children.TopicSections.visit(section)
   else ((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()
  }}
 },
 guards:{LeaveGuard:{when:'written',ask:'LeaveWithInput'}},
 asking:{resets:['memoryId']},
 messages:{
  Discard:{key:'K002',note:'書きかけの入力を残したまま、欄を閉じるか、別のトピックを選ぶ前。next は選ぼうとしたトピック',args:{next:'text'},events:asked,
   confirm:({setForm,keep,close}:Methods,{next}:Asked<'Discard'>)=>{if(next){setForm(undefined);keep(next,1)}else close()},
   priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K006',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.Topics.LeaveLoss'))},
  RemoveTopic:{key:'K005',note:'トピックを削除する前。参照されていないときだけ出す',args:{id:'text',title:'text',revision:'number'},events:asked,
   confirm:({remove}:Methods,{id,revision}:Asked<'RemoveTopic'>)=>remove(id,revision),
   priority:'Normal',composition:confirm(str('Workbench.Topics.Message.Remove'),str('Workbench.Topics.Message.RemoveLoss',{id:bind('args.id'),title:bind('args.title')}),str('Standard.Action.Delete'))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),panel:{name:'TopicView',value:'topics'}},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   views:[{part:'Views',of:'Tabs.Primary',props:{label:str('Workbench.Topics.Views'),options:[{id:'topics',label:str('Workbench.Topics.View.Topics')},{id:'homework',label:str('Workbench.Topics.View.Homework')}],value:'topics',onChange:event('changeView',raised()),panel:'TopicView'}}],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,editable,closed),button('Create',str('Workbench.Topics.Create'),event('create'))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.Topics.List'),second:str('Workbench.Topics.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.Topics.Search'),keepClear:true,value:bind('terms.query'),onChange:event('search','query',raised()),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('model.topics.length')},children:[
    {part:'ByOwner',of:'Select.Compact',props:{label:str('Workbench.Topics.Owner'),value:bind('terms.owner'),options:bind('ownerOptions'),onChange:event('search','owner',raised())}},
    {part:'ByState',of:'Select.Compact',props:{label:str('Workbench.Topics.State'),value:bind('terms.state'),options:bind('stateOptions'),onChange:event('search','state',raised())}},
    {part:'ByOrder',of:'Select.Compact',props:{label:str('Workbench.Topics.Order'),value:choose(equals('terms.order','created'),'created','updated'),options:[{id:'updated',label:str('Workbench.Topics.Order.Updated')},{id:'created',label:str('Workbench.Topics.Order.Created')}],onChange:event('search','order',raised())}}
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.Topics.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.Topics.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
