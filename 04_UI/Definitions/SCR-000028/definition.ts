import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Carried,Choice,Form,Input,MeetingsMethods as Methods,MeetingsScope as Scope,Task,Terms} from '@ui/Workbench/screens/SCR-000028'
import type {Action,Reference} from '@ui/Workbench/screens/SCR-000026'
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
type Minutes=Readonly<{title:string;held:string;people:readonly string[];summary:string;agenda:readonly Readonly<{id:string;title:string;text:string}>[];carry:readonly string[]}>
type MinutesState=Readonly<{input:Minutes;setInput:(to:Minutes)=>void;lastAgenda:number}>
const minutesTypes={
 Input:{title:'text',held:'text',people:'text[]',summary:'text',agenda:'Topics.Agenda[]',carry:'text[]'},
 InputPart:['title','held','summary'],
 AgendaPart:['title','text'],
 AgendaRow:{id:'text',title:'text',text:'text',lacks:'boolean',name:'str',used:'boolean'},
 Named:{id:'text',label:'text'}
} as const
const agendaOf=(x:Minutes)=>x.agenda.filter(g=>g.title.trim()||g.text.trim())
const incomplete=(x:Minutes)=>!x.title.trim()||!x.held||!x.people.length||agendaOf(x).some(g=>!g.title.trim())
const minutesFields=():readonly Placed[]=>{
 const required=(key:string,label:Str):Box=>({invalid:bind('lacks.'+key),error:choose('lacks.'+key,str('Workbench.Shared.Required',{name:label}))}),
  own=(id:string,label:Str,of:string,key:string,props:Box,must=false)=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},must),
  title=str('Workbench.Meetings.Title'),held=str('Workbench.Meetings.Held'),people=str('Workbench.Meetings.People'),part=str('Workbench.Meetings.Agenda.Title'),carry=str('Workbench.Meetings.CarryChoice')
 return [
  own('MeetingTitle',title,'TextField.Primary','title',required('title',title),true),
  own('MeetingHeld',held,'DateField.DateTime','held',{region:'Asia/Tokyo',...required('held',held)},true),
  {part:'MeetingPeople',of:'CheckboxGroup.Primary',props:{label:people,options:bind('people'),value:bind('input.people'),error:choose('lacks.people',str('Workbench.Shared.Required',{name:people})),onChange:event('choosePeople',raised())}},
  own('MeetingSummary',str('Workbench.Meetings.Summary'),'TextArea.Primary','summary',{rows:3}),
  strong('AgendaHeading',str('Workbench.Meetings.Agenda')),
  {part:'AgendaRow',of:'Container.Card',each:{of:bind('agendaRows'),as:'g',key:bind('g.id')},children:[frame('AgendaBody',stack,[
   frame('AgendaHead',line,[strong('AgendaNo',bind('g.name')),{...iconButton('DropAgenda','close',str('Workbench.Meetings.Agenda.Drop',{name:bind('g.name')}),event('dropAgenda',bind('g.id'))),when:all(not(equals('agendaRows.length',1)),not('g.used'))}]),
   when(bind('g.used'),secondary('AgendaUsed',str('Workbench.Meetings.Agenda.Used'))),
   field('AgendaName',part,'TextField.Primary',{value:bind('g.title'),onChange:event('fillAgenda',bind('g.id'),'title',raised()),invalid:bind('g.lacks'),error:choose('g.lacks',str('Workbench.Shared.Required',{name:part}))}),
   field('AgendaText',str('Workbench.Meetings.Agenda.Text'),'TextArea.Primary',{value:bind('g.text'),rows:3,onChange:event('fillAgenda',bind('g.id'),'text',raised())})
  ])]},
  frame('AgendaActs',row,[button('AddAgenda',str('Workbench.Meetings.Agenda.Add'),event('addAgenda'))]),
  strong('CarryHeading',carry),
  when(equals('offers.length',0),secondary('NoCarry',str('Workbench.Meetings.NoCarryChoice'))),
  when(not(equals('offers.length',0)),{part:'MeetingCarry',of:'CheckboxGroup.Primary',props:{label:carry,options:bind('offers'),value:bind('input.carry'),error:choose('lacks.carry',str('Workbench.Meetings.CarryLate')),onChange:event('chooseCarry',raised())}}),
  secondary('CarryNote',str('Workbench.Meetings.CarryNote'))
 ]
}
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const two=(n:number)=>String(n).padStart(2,'0')
const short=(iso:string)=>{const [,m,d]=iso.split('-');return Number(m)+'/'+Number(d)}
const name=str('Workbench.Function.Meetings')
const empty:Terms={turn:0,query:'',month:'',person:'',order:''}
const blank:Input={title:'',held:'',people:[],summary:'',agenda:[],carry:[]}
const noTask:Task={topic:'',text:'',assignee:'',due:'',condition:''}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const part=(id:string,label:Str,of:string,key:keyof Task,props:Box={},required=false):Placed=>field(id,label,of,{value:bind('task.'+key),onChange:event('fillTask',key,raised()),...props},required)
const missing=(key:string,label:Str):Box=>({invalid:bind('lacks.'+key),error:choose('lacks.'+key,str('Workbench.Shared.Required',{name:label}))})
const editable=bind('model.permitted.write'),closed=not(present('form')),ready=equals('model.status','Ready')
const progress=(a:Action)=>a.done?str('Workbench.Meetings.Progress.Done'):!a.reports.length?str('Workbench.Meetings.Progress.None'):a.reports[0]!.ack?str('Workbench.Meetings.Progress.Confirmed'):str('Workbench.Meetings.Progress.Reported')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.Meetings.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 when(not(equals('shown.length',0)),{part:'Meetings',of:'List.Section',props:{label:str('Workbench.Meetings.List'),sections:repeat({of:bind('days'),as:'g',key:bind('g.id')},{id:bind('g.id'),name:bind('g.id'),children:nodes({
  part:'MeetingItem',of:'ListItem.Primary',each:{of:bind('g.rows'),as:'x',key:bind('x.id')},props:{title:bind('x.title'),overline:bind('x.label'),supporting:bind('x.note'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{trailing:[{...badge('OldRow',str('Workbench.Meetings.OldRow'),'Quiet','Outlined'),when:bind('x.legacy')}]}
 })})}}),
 when(equals('shown.length',0),state('NoMeetings',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.Meetings.NoMatch'),str('Workbench.Meetings.None')),choose('filtered',str('Workbench.Meetings.NoMatchAdvice'),str('Workbench.Meetings.NoneAdvice'))))
]}
const editor:Placed={part:'Editor',of:'Frame.Primary',when:present('form'),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',bind('formTitle')),
 {group:minutesFields(),when:equals('form.mode','Minutes')},
 {group:[
  pair('TaskSource',str('Workbench.Meetings.Task.Source'),bind('taskSource')),
  part('TaskTopic',str('Workbench.Meetings.Task.Topic'),'Select.Primary','topic',{options:bind('topicOptions'),...missing('topic',str('Workbench.Meetings.Task.Topic'))},true),
  part('TaskText',str('Workbench.Meetings.Task.Text'),'TextArea.Primary','text',{rows:3,...missing('text',str('Workbench.Meetings.Task.Text'))},true),
  part('TaskAssignee',str('Workbench.Meetings.Task.Assignee'),'Select.Primary','assignee',{options:bind('assignees')}),
  part('TaskDue',str('Workbench.Meetings.Task.Due'),'DateField.Date','due'),
  part('TaskCondition',str('Workbench.Meetings.Task.Condition'),'TextField.Primary','condition'),
  secondary('TaskNote',str('Workbench.Meetings.Task.Note',{name:bind('model.me')}))
 ],when:equals('form.mode','Homework')},
 failure,
 frame('EditorActs',{...row,Justify:'End'},[
  button('CancelEdit',str('Standard.Action.Cancel'),event('askClose')),
  button('SaveEdit',choose(equals('form.mode','Minutes'),str('Workbench.Meetings.Save'),str('Workbench.Meetings.Task.Run')),event('save'),{disabled:bind('unsure')},'Primary')
 ])
]}
const removal:Placed={group:[
 when(all('model.permitted.remove','removable'),frame('RemoveRow',row,[button('Remove',str('Workbench.Meetings.Remove'),event('askRemove'),{disabled:bind('waiting')},'Danger')])),
 when(all('model.permitted.remove',not('removable')),secondary('RemoveNote',str('Workbench.Meetings.RemoveNote'))),
 when(not('model.permitted.remove'),secondary('RemoveDenied',str('Workbench.Meetings.RemoveDenied')))
]}
const reading:Placed={...sections('MeetingSections',str('Workbench.Meetings.Sections'),bind('selectedId'),[
 {id:'now',title:str('Workbench.Meetings.Section.Now'),content:[
  paragraph('NowText',bind('meeting.summary')),
  pairs('NowPairs',pair('NowHeld',str('Workbench.Meetings.Held'),bind('held')),pair('NowPeople',str('Workbench.Meetings.People'),bind('attendees')),pair('NowRevision',str('Workbench.Meetings.Revision'),bind('meeting.revision'))),
  when(bind('meeting.legacy'),secondary('Legacy',str('Workbench.Meetings.Legacy')))
 ]},
 {id:'carry',title:str('Workbench.Meetings.Section.Carry'),content:[
  when(equals('carried.length',0),state('NoCarried','Empty',str('Workbench.Meetings.NoCarried'))),
  {part:'Carried',of:'Container.Card',each:{of:bind('carried'),as:'c',key:bind('c.id')},children:[frame('CarriedBody',{Gap:'L4',WidthMode:'Fill'},[
   frame('CarriedHead',line,[text('CarriedTitle','BodyMedium',bind('c.title'),{weight:'Bold',role:'Paragraph'}),badge('CarriedState',bind('c.state'),bind('c.tone'))]),
   pair('CarriedThen',str('Workbench.Meetings.Carried.Then'),bind('c.then')),
   {...pair('CarriedReport',str('Workbench.Meetings.Carried.Report'),bind('c.report')),when:present('c.report')},
   {...secondary('CarriedAck',bind('c.ack')),when:present('c.ack')},
   frame('CarriedLinks',row,[
    button('OpenHomework',str('Workbench.Meetings.Open.Homework',{id:bind('c.id')}),event('leave',bind('c.to'),'carry','')),
    button('OpenFrom',str('Workbench.Meetings.Open.From',{id:bind('c.from')}),event('openFrom',bind('c.from')))
   ])
  ])]}
 ]},
 {id:'notes',title:str('Workbench.Meetings.Section.Notes'),content:[
  frame('NotesTools',row,[button('OpenFull',str('Workbench.Meetings.Full'),event('showFull',true))]),
  {part:'Agenda',of:'Container.Card',each:{of:bind('agenda'),as:'g',key:bind('g.id')},children:[frame('AgendaItem',{Gap:'L4',WidthMode:'Fill'},[
   frame('AgendaItemHead',line,[frame('AgendaNames',row,[text('AgendaItemTitle','BodyMedium',bind('g.name'),{weight:'Bold',role:'Heading3'}),{...badge('Aimed',str('Workbench.Meetings.Aimed'),'Accent','Outlined'),when:equals('g.id',bind('aimed'))}]),
    {...button('AddHomework',str('Workbench.Meetings.Task'),event('openTask',bind('g.id')),{disabled:bind('waiting')}),when:all(editable,not('meeting.legacy'))}]),
   paragraph('AgendaItemText',bind('g.text')),
   frame('AgendaLinks',row,[{part:'AgendaLink',of:'Button.Secondary',each:{of:bind('g.links'),as:'l',key:bind('l.id')},props:{onClick:event('leave',bind('l.to'),'notes',bind('g.id'))},children:[words(bind('l.label'))]}])
  ])]}
 ]},
 {id:'refs',title:str('Workbench.Meetings.Section.Refs'),content:[listOf('Refs',str('Workbench.Meetings.Section.Refs'),'refs',str('Workbench.Meetings.NoRefs'),{title:bind('x.title'),overline:nodes(text('RefId','BodyMedium',bind('x.id'),{tone:'Muted'})),chevron:true,onSelect:event('leave',bind('x.to'),'refs','')})]},
 {id:'care',title:str('Workbench.Meetings.Section.Care'),content:[
  paragraph('CareText',str('Workbench.Meetings.Care')),
  pairs('CarePairs',pair('CareRecords',str('Workbench.Meetings.Care.Records'),str('Workbench.Shared.Count',{count:bind('uses.records')})),pair('CareHomework',str('Workbench.Meetings.Care.Homework'),str('Workbench.Shared.Count',{count:bind('uses.homework')})),pair('CareMeetings',str('Workbench.Meetings.Care.Meetings'),str('Workbench.Shared.Count',{count:bind('uses.meetings')}))),
  when(not('meeting.legacy'),removal)
 ]}
]),when:all(present('meeting'),closed)}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.Meetings.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...identifier('DetailId',bind('meeting.id'),'Copyable'),when:present('meeting')},
  frame('DetailActs',{...row,Gap:'L3'},[
   {...button('Edit',str('Workbench.Meetings.Edit'),event('openMinutes'),{disabled:bind('waiting')}),when:all(editable,present('meeting'),not('meeting.legacy'),closed)},
   when(present('cameFrom'),button('Return',str('Workbench.Meetings.Return',{id:bind('cameFrom')}),event('returnTo')))
  ])
 ]),
 when(present('meeting'),text('DetailTitle','HeadingSmall',bind('meeting.title'),{role:'Heading2',tone:'Strong'})),
 when(all(not(editable),present('meeting')),secondary('ReadOnly',str('Workbench.Shared.ReadOnly'))),
 when(present('moved'),{...secondary('Moved',bind('moved')),props:{tone:'Secondary',role:'Status'}}),
 unsettled(),outcome,
 when(all('retained',present('meeting')),secondary('Retained',str('Workbench.Shared.Retained')))
])]},children:[
 editor,reading,
 when(not(present('meeting')),state('NoMeeting',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.Meetings.Unselected'),str('Workbench.Shared.Missing',{id:bind('selectedId')})),choose(equals('selectedId',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
const fullDialog:Placed={part:'FullDialog',of:'Dialog.Primary',when:all('fullOpen',present('read')),appearance:{Container:{WidthMode:'Fixed',Width:{value:92,unit:'%'},MaxWidth:{value:60,unit:'em'}}},props:{title:str('Workbench.Meetings.Full'),cancel:event('showFull',false)},children:[frame('FullBody',{Gap:'L6',WidthMode:'Fill'},[
 field('FullRevision',str('Workbench.Meetings.Full.Revision'),'Select.Primary',{value:bind('read.id'),options:bind('revisions'),onChange:event('readRevision',raised())}),
 when(not('read.latest'),secondary('FullOld',str('Workbench.Meetings.Full.Old'))),
 text('FullTitle','HeadingSmall',bind('read.title'),{role:'Heading3',tone:'Strong'}),
 paragraph('FullSummary',bind('read.summary')),
 {part:'FullAgenda',of:'Frame.Primary',each:{of:bind('read.agenda'),as:'g',key:bind('g.id')},appearance:{Container:{Gap:'L3',WidthMode:'Fill'}},children:[text('FullName','BodyMedium',bind('g.name'),{weight:'Bold'}),paragraph('FullText',bind('g.text'))]},
 frame('FullActs',{...row,Justify:'End'},[button('CloseFull',str('Standard.Action.Close'),event('showFull',false))])
])]}
export default {
 id:'SCR-000028',
 name:'Meetings',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  Arrival:{turn:'number',item:'text',part:'text?'},
  Terms:{turn:'number',query:'text',month:'text',person:'text',order:'text'},
  TermPart:['query','month','person','order'],
  ...minutesTypes,
  Task:{topic:'text',text:'text',assignee:'text',due:'text',condition:'text'},
  TaskPart:Object.keys(noTask) as (keyof Task)[],
  FormMode:['Minutes','Homework'],
  // agenda は、新しい宿題の出所にする議題。
  Form:{mode:'FormMode',target:'text',revision:'number',agenda:'text'},
  Lacks:{title:'boolean',held:'boolean',people:'boolean',carry:'boolean',topic:'boolean',text:'boolean'},
  Row:{id:'text',title:'text',label:'text',note:'str',legacy:'boolean'},
  Day:{id:'text',rows:'Row[]'},
  Carried:{id:'text',title:'text',state:'str',tone:'Badge.BadgeTone',then:'text',report:'str?',ack:'str?',from:'text',to:'Topics.Reference'},
  Jump:{id:'text',label:'str',to:'Topics.Reference'},
  Noted:{id:'text',name:'str',text:'text',links:'Jump[]'},
  Spoken:{id:'text',name:'str',text:'text'},
  Read:{id:'text',latest:'boolean',title:'text',summary:'text',agenda:'Spoken[]'},
  Gathering:{id:'text',title:'text',to:'Topics.Reference'},
  Uses:{records:'number',homework:'number',meetings:'number'},
  Result:{target:'text',text:'str'},
  // 参照先へ移る前に読んでいた節・議題と、そのときの改訂。
  Spot:{id:'text',section:'text',agenda:'text',revision:'number',row:'text'},
  Choice:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Topics.Model',note:'トピック・宿題・会議の記録。トピック（SCR-000026）と同じ値を渡す'},
  arrival:{type:'Arrival?',note:'別の画面から渡された会議。turn が変わったときだけ選び直す。part は、議題（agenda:番号）か、引き継ぎ（carry）'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ会議'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた会議の番号。新しい会議が着くまで、利用者の選択を使う'},
  given:{type:'Terms?',state:true,remember:'memoryId',note:'利用者が決めた条件'},
  spot:{type:'Spot?',state:true,remember:'memoryId',note:'参照先へ移る前に読んでいた節・議題・改訂。戻ったときに同じ所から続け、改訂が進んでいれば知らせる'},
  cameFrom:{type:'text?',state:true,remember:'memoryId',note:'引き継ぎ元を開く前に見ていた会議'},
  fullOpen:{type:'boolean',state:true,default:false},
  fullChosen:{type:'text',state:true,default:'',note:'全文で読む改訂。空の文字は、いまの改訂'},
  form:{type:'Form?',state:true,resets:['memoryId'],note:'開いている入力の欄。対象と、書き始めたときの改訂'},
  input:{type:'Input',state:true,initial:()=>blank,resets:['memoryId']},
  inputBase:{type:'Input',state:true,initial:()=>blank,resets:['memoryId'],note:'欄を開いたときの内容。入力があるかを照らす'},
  task:{type:'Task',state:true,initial:()=>noTask,resets:['memoryId']},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'保存できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの欄から出した、結果が分からない依頼の番号。この依頼の結果だけで、欄を閉じる'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  terms:{type:'Terms',note:'新しい対象が着いたら、その対象を一覧で見失わないよう条件を外す',get:({arrival,given}:Scope)=>given&&given.turn===(arrival?.turn??0)?given:empty},
  filtered:{type:'boolean',get:({terms}:Scope)=>!!(terms.query||terms.month||terms.person)},
  shown:{type:'Topics.Meeting[]',note:'条件に合う会議',get:({model,terms:{query,month,person,order}}:Scope)=>{
   const q=query.trim().toLowerCase()
   return model.meetings.filter(m=>(!q||(m.id+' '+m.title+' '+m.summary+' '+m.agenda.map(g=>g.title+' '+g.text).join(' ')).toLowerCase().includes(q))&&(!month||m.held.startsWith(month))&&(!person||m.people.includes(person))).sort((a,b)=>order==='old'?a.held.localeCompare(b.held):b.held.localeCompare(a.held))
  }},
  days:{type:'Day[]',note:'開催日ごとのまとまり',get:({shown,model}:Scope)=>[...new Set(shown.map(m=>m.held.slice(0,10)))].map(day=>({id:day,rows:shown.filter(m=>m.held.startsWith(day)).map(m=>({id:m.id,title:m.title,label:m.held.slice(11)+' · '+m.id,legacy:!!m.legacy,note:str('Workbench.Meetings.RowNote',{people:m.people,homework:model.actions.filter(a=>a.source?.meeting===m.id).length})}))}))},
  selectedId:{type:'text',note:'選んだ会議。まだ選んでいないときは、一覧の先頭',get:({arrival,fresh,chosenId,shown}:Scope)=>fresh&&arrival?arrival.item:chosenId??shown[0]?.id??''},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  meeting:{type:'Topics.Meeting?',get:({model,selectedId}:Scope)=>model.meetings.find(x=>x.id===selectedId)},
  aimed:{type:'text?',note:'別の画面から指された議題か、参照先へ移る前に読んでいた議題',get:({arrival,fresh,spot,selectedId}:Scope)=>fresh?arrival?.part?.startsWith('agenda:')?arrival.part.slice(7):undefined:spot?.id===selectedId&&spot.agenda?spot.agenda:undefined},
  held:{type:'text',get:({meeting}:Scope)=>(meeting?.held??'').replace('T',' ')},
  attendees:{type:'text',get:({meeting}:Scope)=>(meeting?.people??[]).join('、')},
  moved:{type:'str?',note:'参照先を見ている間に、読んでいた会議が直されたこと',get:({spot,meeting}:Scope)=>spot&&meeting&&spot.id===meeting.id&&!!spot.revision&&spot.revision!==meeting.revision?str('Workbench.Meetings.Moved',{from:spot.revision,to:meeting.revision}):undefined},
  linked:{type:'Topics.Action[]',note:'この会議を出所とする宿題',get:({model,selectedId}:Scope)=>model.actions.filter(a=>a.source?.meeting===selectedId)},
  carried:{type:'Carried[]',note:'引き継いだときの約束と、いまの報告を並べる',get:({meeting,model}:Scope)=>(meeting?.carry??[]).map((c):Carried=>{
   const a=model.actions.find(x=>x.id===c.action),r=a?.reports[0]
   if(!a)return {id:c.action,title:'#'+c.action,state:str('Workbench.Meetings.Carried.Missing'),tone:'Quiet' as const,then:c.then,from:c.from,to:{to:'homework',item:c.action}}
   return {id:a.id,title:'#'+a.id+'　'+a.text,state:progress(a),tone:a.done?'Success' as const:r&&!r.ack?'Warning' as const:'Neutral' as const,then:c.then,from:c.from,to:{to:'homework' as const,item:a.id,...(r?{part:'report:'+r.no}:{})},
    ...(r?{report:str('Workbench.Meetings.Carried.Latest',{no:two(r.no),text:r.text}),ack:r.ack?str('Workbench.Meetings.Carried.Ack',{by:r.ack.by}):str('Workbench.Meetings.Carried.Waiting')}:{})}
  })},
  agenda:{type:'Noted[]',get:({meeting,model,linked}:Scope)=>(meeting?.agenda??[]).map(g=>({id:g.id,name:str('Workbench.Meetings.Agenda.Full',{no:g.id,title:g.title}),text:g.text,links:[
   ...linked.filter(a=>a.source?.agenda===g.id).map(a=>({id:'a'+a.id,label:str('Workbench.Meetings.Link.Homework',{id:a.id}),to:{to:'homework' as const,item:a.id}})),
   ...model.topics.flatMap(t=>{const e=t.entries.filter(x=>x.source?.meeting===meeting?.id&&x.source?.agenda===g.id);return e.length?[{id:t.id,label:e.some(x=>x.kind==='Decision')?str('Workbench.Meetings.Link.Decision',{id:t.id}):str('Workbench.Meetings.Link.Topic',{id:t.id}),to:{to:'topic' as const,item:t.id,part:e.some(x=>x.kind==='Decision')?'decisions':'events'}}]:[]})
  ]}))},
  refs:{type:'Gathering[]',get:({model,linked,selectedId}:Scope)=>{const ids=new Set(linked.map(a=>a.topic));return model.topics.filter(t=>ids.has(t.id)||t.entries.some(e=>e.source?.meeting===selectedId)).map(t=>({id:t.id,title:t.title,to:{to:'topic' as const,item:t.id}}))}},
  uses:{type:'Uses',get:({model,linked,selectedId}:Scope)=>({records:model.topics.flatMap(t=>t.entries).filter(e=>e.source?.meeting===selectedId).length,homework:linked.length,meetings:model.meetings.filter(m=>m.carry.some(c=>c.from===selectedId)).length})},
  removable:{type:'boolean',get:({uses}:Scope)=>!uses.records&&!uses.homework&&!uses.meetings},
  revisions:{type:'Choice[]',get:({meeting}:Scope)=>meeting?[{id:'',label:str('Workbench.Meetings.Full.Now',{n:meeting.revision})},...meeting.past.map(p=>({id:String(p.revision),label:str('Workbench.Meetings.Full.Past',{n:p.revision})}))]:[]},
  read:{type:'Read?',note:'全文で読んでいる改訂',get:({meeting,fullChosen}:Scope)=>{
   if(!meeting)return
   const old=meeting.past.find(p=>String(p.revision)===fullChosen),at=old??meeting
   return {id:old?fullChosen:'',latest:!old,title:at.title,summary:at.summary,agenda:at.agenda.map(g=>({id:g.id,name:str('Workbench.Meetings.Agenda.Full',{no:g.id,title:g.title}),text:g.text}))}
  }},
  pending:{type:'Topics.Request[]',note:'選んだ会議への依頼。ここから加えた宿題も含む',get:({model,selectedId}:Scope)=>model.requests.filter(x=>x.target===selectedId||x.command.do==='addAction'&&x.command.source?.meeting===selectedId)},
  made:{type:'Topics.Request[]',note:'まだ番号のない、登録の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='meeting')},
  waiting:{type:'boolean',note:'結果が分からない依頼があり、同じ対象への操作を止めているか',get:({pending}:Scope)=>!!pending.length},
  unsure:{type:'boolean',note:'保存の結果が分からないか。二重に記録しないよう、確かめるまで保存できない',get:({waiting}:Scope)=>waiting},
  retained:{type:'boolean',note:'条件から外れた会議を、詳細に残しているか',get:({meeting,shown}:Scope)=>!!meeting&&!shown.includes(meeting)},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  formTitle:{type:'str',get:({form}:Scope)=>form?.mode==='Homework'?str('Workbench.Meetings.Task'):str('Workbench.Meetings.Edit')},
  taskSource:{type:'text',get:({form,meeting}:Scope)=>(meeting?.id??'')+' 議題 '+(form?.agenda??'')+'　'+(meeting?.agenda.find(g=>g.id===form?.agenda)?.title??'')},
  lacks:{type:'Lacks',note:'空のまま残っている必須の欄と、開催日時より後の会議から引き継ごうとした宿題',get:({checked,input:x,task:t,model,form}:Scope)=>({carry:form?.mode==='Minutes'&&!!x.held&&model.actions.some(a=>x.carry.includes(a.id)&&(model.meetings.find(m=>m.id===a.source?.meeting)?.held??'')>=x.held),title:checked&&!x.title.trim(),held:checked&&!x.held,people:checked&&!x.people.length,topic:checked&&!t.topic,text:checked&&!t.text.trim()})},
  agendaRows:{type:'AgendaRow[]',get:({input:x,checked,usedAgenda}:Scope)=>x.agenda.map(g=>({...g,lacks:checked&&!g.title.trim()&&!!g.text.trim(),name:str('Workbench.Meetings.Agenda.Name',{no:g.id}),used:usedAgenda.includes(g.id)}))},
  usedAgenda:{type:'text[]',note:'宿題・記録の出所になっている議題',get:({model,linked,selectedId}:Scope)=>[...linked.map(a=>a.source?.agenda??''),...model.topics.flatMap(t=>t.entries).filter(e=>e.source?.meeting===selectedId).map(e=>e.source?.agenda??'')]},
  lastAgenda:{type:'number',note:'これまでに使った、最も大きい議題の番号',get:({meeting,usedAgenda}:Scope)=>Math.max(0,...[...(meeting?.agenda??[]),...(meeting?.past??[]).flatMap(p=>p.agenda)].map(g=>Number(g.id)),...usedAgenda.map(Number))},
  people:{type:'Named[]',get:({model}:Scope)=>model.people.map(id=>({id,label:id}))},
  offers:{type:'Named[]',note:'引き継げる宿題。書いている開催日時より前の会議から出た、未完了のものと、すでに選んだもの',get:({model,input:x}:Scope)=>model.actions.filter(a=>{const from=model.meetings.find(m=>m.id===a.source?.meeting);return x.carry.includes(a.id)||!a.done&&!!from&&from.held<x.held}).map(a=>({id:a.id,label:'#'+a.id+'　'+a.text+'（'+(a.owner??'—')+' · '+(a.source?.meeting??'')+'）'}))},
  assignees:{type:'Choice[]',get:({people}:Scope)=>[{id:'',label:str('Workbench.Meetings.Undecided')},...people]},
  topicOptions:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Meetings.ChooseTopic')},...model.topics.map(x=>({id:x.id,label:x.id+'　'+x.title}))]},
  monthOptions:{type:'Choice[]',get:({model}:Scope):readonly Choice[]=>[{id:'',label:str('Workbench.Shared.All')},...[...new Set(model.meetings.map(m=>m.held.slice(0,7)))].sort().reverse().map(id=>({id,label:id}))]},
  personOptions:{type:'Choice[]',get:({people}:Scope)=>[{id:'',label:str('Workbench.Shared.All')},...people]},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({form,input:x,inputBase,task}:Scope)=>!!form&&(form.mode==='Minutes'?!same(x,inputBase):!same(task,noTask))}
 },
 events:{
  execute:{args:['Topics.Command'],returns:'Topics.Outcome',note:'議事録の編集・宿題の追加・削除と、結果の照会の要求。答え方は、トピック（SCR-000026）と同じ'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['Topics.Reference'],note:'宿題・トピックの、記録がある画面へ進む要求'},
  create:{note:'会議を新しく登録する画面を重ねる要求。選んでいる会議は渡さない'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'選択中の会議を添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  fill:{args:['InputPart','text'],run:({input:x,setInput}:MinutesState,part:'title'|'held'|'summary',value:string)=>setInput({...x,[part]:value})},
  choosePeople:{args:['text[]'],run:({input:x,setInput}:MinutesState,people:readonly string[])=>setInput({...x,people})},
  chooseCarry:{args:['text[]'],run:({input:x,setInput}:MinutesState,carry:readonly string[])=>setInput({...x,carry})},
  fillAgenda:{args:['text','AgendaPart','text'],run:({input:x,setInput}:MinutesState,id:string,part:'title'|'text',value:string)=>setInput({...x,agenda:x.agenda.map(g=>g.id===id?{...g,[part]:value}:g)})},
  addAgenda:{note:'議題を加える。番号は、使ったものより大きくする。前の改訂と、宿題・記録の出所に使った番号も、もう一度使わない',run:({input:x,setInput,lastAgenda}:MinutesState)=>setInput({...x,agenda:[...x.agenda,{id:String(Math.max(lastAgenda,...x.agenda.map(g=>Number(g.id)))+1).padStart(2,'0'),title:'',text:''}]})},
  dropAgenda:{args:['text'],run:({input:x,setInput}:MinutesState,id:string)=>setInput({...x,agenda:x.agenda.filter(g=>g.id!==id)})},
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  choose:{args:['text'],note:'別の会議を選ぶ。書きかけの入力があれば、先に確かめる',run:({selectedId,written,keep,setForm,setCameFrom,ask}:Methods,id:string)=>{
   if(id!==selectedId&&written){ask('Discard',{next:id});return}
   if(id!==selectedId){setForm(undefined);setCameFrom(undefined)}
   keep(id,1)
  }},
  openFrom:{args:['text'],note:'引き継ぎ元の会議を開く。元の会議へ戻れるように覚える',run:({selectedId,written,choose,setCameFrom}:Methods,id:string)=>{const go=!written,from=selectedId;choose(id);if(go)setCameFrom(from)}},
  returnTo:{run:({cameFrom,choose,setSpot}:Methods)=>{if(!cameFrom)return;const back=cameFrom;choose(back);setSpot({id:back,section:'carry',agenda:'',revision:0,row:''})}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,days,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedId,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=days.flatMap(g=>g.rows).findIndex(x=>x.id===selectedId);if(at<0||!children.Meetings?.focus(at))children.Listing?.focus()})
  }},
  search:{args:['TermPart','text'],note:'条件を変える。選んでいる会議は、条件から外れても替えない',run:({arrival,terms,setGiven,selectedId,chosenId,setChosenId}:Methods,at:'query'|'month'|'person'|'order',value:string)=>{if(chosenId===undefined&&selectedId)setChosenId(selectedId);setGiven({...terms,turn:arrival?.turn??0,[at]:value})}},
  clearTerms:{run:({arrival,terms,setGiven}:Methods)=>setGiven({...empty,order:terms.order,turn:arrival?.turn??0})},
  leave:{args:['Topics.Reference','text','text'],note:'参照先へ移る前に、いまの選択・節・議題・改訂を覚える',run:({selectedId,meeting,keep,setSpot,open}:Methods,to:Reference,section:string,agenda:string)=>{keep(selectedId,1);setSpot({id:selectedId,section,agenda,revision:meeting?.revision??0,row:to.item??''});open(to)}},
  showFull:{args:['boolean'],run:({setFullOpen,setFullChosen}:Methods,on:boolean)=>{setFullChosen('');setFullOpen(on)}},
  readRevision:{args:['text'],run:({setFullChosen}:Methods,id:string)=>setFullChosen(id)},
  begin:{args:['Form'],run:({selectedId,keep,setForm,setChecked,setFailure,setSent,setResult,setSpot,afterUpdate,reveal,children}:Methods,form:Form)=>{
   keep(selectedId,1);setForm(form);setChecked(false);setFailure(undefined);setSent(undefined);setResult(undefined);setSpot(undefined)
   reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  openMinutes:{run:({meeting:m,waiting,begin,setInput,setInputBase}:Methods)=>{
   if(!m||waiting)return
   const to:Input={title:m.title,held:m.held,people:m.people,summary:m.summary,agenda:m.agenda,carry:m.carry.map(c=>c.action)}
   setInput(to);setInputBase(to);begin({mode:'Minutes',target:m.id,revision:m.revision,agenda:''})
  }},
  openTask:{args:['text'],run:({meeting:m,waiting,begin,setTask}:Methods,agenda:string)=>{if(m&&!waiting){setTask(noTask);begin({mode:'Homework',target:m.id,revision:m.revision,agenda})}}},
  fillTask:{args:['TaskPart','text'],run:({task,setTask}:Methods,at:keyof Task,value:string)=>setTask({...task,[at]:value})},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('Discard',{next:''});else close()}},
  close:{note:'入力の欄を閉じ、欄を開いた節へ戻る',run:({form,setForm,setSent,setFailure,afterUpdate,reveal,children}:Methods)=>{
   setForm(undefined);setSent(undefined);setFailure(undefined)
   const section=form?.mode==='Minutes'?'now':'notes'
   reveal('Second');afterUpdate(()=>{if(children.MeetingSections)children.MeetingSections.visit(section);else (children.Detail??children.Listing)?.focus()})
  }},
  save:{run:({form:f,input:x,task:t,unsure,lacks,model,meeting,execute,setChecked,setFailure,setSent,setResult,close,afterUpdate,reveal,children}:Methods)=>{
   if(!f||unsure)return
   setChecked(true)
   if(f.mode==='Minutes'?incomplete(x)||lacks.carry:!t.topic||!t.text.trim())return
   const carry=x.carry.flatMap(id=>{const old=meeting?.carry.find(c=>c.action===id),a=model.actions.find(y=>y.id===id);return old?[old]:a?.source?[{from:a.source.meeting,action:id,then:a.condition??a.text}]:[]}),
    r=execute(f.mode==='Minutes'?{do:'editMeeting',id:f.target,revision:f.revision,title:x.title.trim(),held:x.held,people:x.people,summary:x.summary,agenda:agendaOf(x),carry}
     :{do:'addAction',topic:t.topic,text:t.text.trim(),requester:model.me,...(t.assignee?{owner:t.assignee}:{}),...(t.due?{due:t.due}:{}),...(t.condition.trim()?{condition:t.condition.trim()}:{}),source:{meeting:f.target,agenda:f.agenda}})
   if(r.status!=='Done'){setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown'){reveal('Second');afterUpdate(()=>children.Editor?.focus())}return}
   setResult({target:f.target,text:r.text});close()
   reveal('Second');afterUpdate(()=>children.MeetingSections?.visit(f.mode==='Minutes'?'now':'notes'))
  }},
  askRemove:{run:({meeting:m,ask}:Methods)=>{if(m)ask('RemoveMeeting',{id:m.id,title:m.title,revision:m.revision})}},
  remove:{args:['text','number'],note:'消した後は、何も選ばず、一覧の側で結果を示す',run:({execute,setResult,setChosenId,setChosenStep,arrival,setTaken,waiting,afterUpdate,children,reveal}:Methods,id:string,revision:number)=>{
   if(waiting)return
   const r=execute({do:'removeMeeting',id,revision})
   if(r.status!=='Done'){setResult({target:id,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});return}
   setChosenId('');setChosenStep(0);setTaken(arrival?.turn);setResult({target:'',text:r.text})
   reveal('First');afterUpdate(()=>children.Listing?.focus())
  }},
  detachView:{note:'入力と確認は渡さない',run:({selectedId,detach}:Methods)=>detach([...selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの欄から出した依頼だけで欄を閉じ、ほかの依頼は結果だけを示す',run:({model,execute,selectedId,sent,setSent,setFailure,setResult,close,afterUpdate,reveal,children}:Methods,id:string)=>{
   const made=model.requests.find(x=>x.id===id)?.target==='meeting',r=execute({do:'inquire',request:id})
   setResult({target:made&&id!==sent?'':selectedId,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text})
   if(r.status!=='Unknown'){reveal(made&&id!==sent?'First':'Second');afterUpdate(()=>(made&&id!==sent?children.Listing:children.Editor??children.Detail)?.focus())}
   if(id!==sent||r.status==='Unknown')return
   setSent(undefined)
   if(r.status==='Done')close();else setFailure(r.text)
  }},
  focus:{public:true,note:'内容へ焦点を移す。議題・引き継ぎを指して開いたときと、参照先から戻ったときは、その節へ移す',run:({arrival,fresh,spot,selectedId,refs,narrow,step,children,sides}:Methods)=>{
   const row=!fresh&&spot?.id===selectedId&&spot.section==='refs'?refs.findIndex(x=>x.to.item===spot.row):-1
   if(row>=0&&children.Refs?.focus(row))return
   const section=fresh?arrival?.part?.startsWith('agenda:')?'notes':arrival?.part:spot?.id===selectedId?spot.section:undefined
   if(section&&children.MeetingSections)children.MeetingSections.visit(section)
   else ((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()
  }}
 },
 guards:{LeaveGuard:{when:'written',ask:'LeaveWithInput'}},
 asking:{resets:['memoryId']},
 messages:{
  Discard:{key:'K004',note:'書きかけの入力を残したまま、欄を閉じるか、別の会議を選ぶ前。next は選ぼうとした会議',args:{next:'text'},events:asked,
   confirm:({setForm,keep,close}:Methods,{next}:Asked<'Discard'>)=>{if(next){setForm(undefined);keep(next,1)}else close()},
   priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K007',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.Meetings.LeaveLoss'))},
  RemoveMeeting:{key:'K006',note:'会議を削除する前。参照されていないときだけ出す',args:{id:'text',title:'text',revision:'number'},events:asked,
   confirm:({remove}:Methods,{id,revision}:Asked<'RemoveMeeting'>)=>remove(id,revision),
   priority:'Normal',composition:confirm(str('Workbench.Meetings.Message.Remove'),str('Workbench.Meetings.Message.RemoveLoss',{id:bind('args.id'),title:bind('args.title')}),str('Standard.Action.Delete'))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,editable,closed),button('Create',str('Workbench.Meetings.Create'),event('create'))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.Meetings.List'),second:str('Workbench.Meetings.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.Meetings.Search'),keepClear:true,value:bind('terms.query'),onChange:event('search','query',raised()),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('model.meetings.length')},children:[
    {part:'ByMonth',of:'Select.Compact',props:{label:str('Workbench.Meetings.Month'),value:bind('terms.month'),options:bind('monthOptions'),onChange:event('search','month',raised())}},
    {part:'ByPerson',of:'Select.Compact',props:{label:str('Workbench.Meetings.People'),value:bind('terms.person'),options:bind('personOptions'),onChange:event('search','person',raised())}},
    {part:'ByOrder',of:'Select.Compact',props:{label:str('Workbench.Meetings.Order'),value:choose(equals('terms.order','old'),'old','new'),options:[{id:'new',label:str('Workbench.Meetings.Order.New')},{id:'old',label:str('Workbench.Meetings.Order.Old')}],onChange:event('search','order',raised())}}
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.Meetings.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.Meetings.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  fullDialog,
  messages()
 ]}
} satisfies ScreenDefinition
