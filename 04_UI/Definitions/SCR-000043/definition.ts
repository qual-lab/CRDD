import {all,any,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {AdministratorHandoverMethods as Methods,AdministratorHandoverScope as Scope,Command,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000043'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
const line={...row,WidthMode:'Fill',Justify:'SpaceBetween'}
const stack={WidthMode:'Fill',Gap:'L4'}
const when=(test:Test,placed:Placed):Placed=>({...placed,when:test})
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const paragraph=(id:string,value:Value):Placed=>text(id,'BodyMedium',value,{role:'Paragraph',lines:'Written'})
const muted=(id:string,value:Value):Placed=>text(id,'BodySmall',value,{tone:'Muted'})
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const badge=(id:string,label:Value,tone:Value,variant='Dot'):Placed=>({part:id,of:'Badge.'+variant,props:{tone},children:[words(label)]})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[muted(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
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
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const requests=(id:string,of:string,inquire:string,more:readonly Placed[]=[]):Placed=>({...frame(id,stack,[
 {part:id+'Item',of:'Container.Card',each:{of:bind(of),as:'q',key:bind('q.id')},children:[frame(id+'Body',line,[
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),muted(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
  button(inquire,str('Workbench.Shared.Inquire'),event('inquire',bind('q.id')))
 ])]},...more
],{role:'Status'}),when:not(equals(of+'.length',0))})
const unsettled=(more:readonly Placed[]=[]):Placed=>requests('Pending','pending','Inquire',more)
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const checkLabel=(path:string)=>choose(equals(path,'Done'),str('Workbench.Shared.CheckDone'),choose(equals(path,'Waiting'),str('Workbench.Shared.CheckWaiting'),choose(equals(path,'Unknown'),str('Workbench.Shared.CheckUnknown'),str('Workbench.Shared.CheckBlocked'))))
const checkTone=(path:string)=>choose(equals(path,'Done'),'Success',choose(equals(path,'Blocked'),'Error','Warning'))
const checkList=(id:string,label:Value,of:string,more:Box={}):Placed=>listOf(id,label,of,str('Workbench.Shared.NoChecks'),{title:bind('x.label'),overline:bind('x.at'),supporting:bind('x.detail'),...more},[badge(id+'State',checkLabel('x.state'),checkTone('x.state'))])
const recordList=(id:string,label:Value,of:string):Placed=>listOf(id,label,of,str('Workbench.Shared.NoRecords'),{title:bind('x.text'),overline:bind('x.at'),supporting:bind('x.by')})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const stepped=(name:Str,label:Str,list:Parameters<typeof sections>[3],heads:readonly Placed[],tools:readonly Placed[]=[],views?:Readonly<{list:readonly Placed[];panel:Value}>):Placed=>({part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),...(views?{panel:views.panel}:{})},slots:{
 ...(views?{views:views.list}:{}),
 title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
 actions:[frame('Tools',{...row,Gap:'L3'},[...tools,refresh])],
 children:[
  {part:'Body',of:'Container.Panel',when:equals('model.status','Ready'),props:{label:name,memoryId:bind('memoryId')},appearance:{...bare,...lowRegion},slots:{header:[frame('BodyHead',stack,heads)]},children:[sections('Steps',label,'steps',list)]},
  unread(name)
 ]
}})
const procedure=(name:Str,label:Str,list:Parameters<typeof sections>[3],tools:readonly Placed[]=[],heads:readonly Placed[]=[]):Placed=>({group:[
 stepped(name,label,list,[...heads,unsettled(),outcome],[back,...tools]),
 messages('request',event('settle',raised(0)))
]})
let issued=0
/** 要求ごとの番号。同じ内容の確認を続けて出しても、別の要求として扱う。 */
const newId=()=>'h'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const free=all(not(present('pending')),not(equals('model.stage','Done')))
export default {
 id:'SCR-000043',
 name:'AdministratorHandover',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  // Unknown は確かめられない、Blocked は満たしていないと確かめた。
  CheckState:['Done','Waiting','Unknown','Blocked'],
  Check:{id:'text',label:'text',state:'CheckState',detail:'text?',at:'text?'},
  Person:{id:'text',name:'text'},
  // checks は、本人との結び付き・有効な資格・管理できるか。
  Candidate:{id:'text',name:'text',checks:'Check[]'},
  Stage:['Choosing','Verifying','Releasing','Done'],
  Request:{id:'text',label:'text',command:'Command'},
  // manage は後任が実際に管理できるか。routes は前任の権限の解除が、それぞれの経路へ反映されたか。
  Model:{status:'Status',revision:'text',id:'text',stage:'Stage',from:'Person',candidates:'Candidate[]',successor:'text?',manage:'Check',routes:'Check[]',records:'UserManagement.Record[]',requests:'Request[]'},
  Command:[{do:['name'],procedure:'text',user:'text',revision:'text'},{do:['askManage','checkManage','release','checkRelease'],procedure:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'},
  ManageStep:['askManage','checkManage','checkRelease'],
  Row:{id:'text',label:'text',state:'CheckState',able:'boolean',detail:'text?'}
 },
 properties:{
  model:{type:'Model',note:'一件の交代。管理者にだけ渡す。revision は、確かめた内容の版'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  rows:{type:'Row[]',note:'引き継げる人。確かめ残しがあれば、最初の一つを示し、選べなくする。結果を待つ間と、解除を始めた後も選べない',get:({model,pending,open}:Scope):Scope['rows']=>model.candidates.map(x=>{const left=x.checks.find(c=>c.state!=='Done');return {id:x.id,label:x.name,state:left?.state??'Done',able:!left&&open&&!pending.length,...(left?{detail:left.label+(left.detail?'（'+left.detail+'）':'')}:{})}})},
  open:{type:'boolean',note:'後任を替えられる段階か。解除を始めた後は替えない',get:({model}:Scope)=>model.stage==='Choosing'||model.stage==='Verifying'},
  successor:{type:'Candidate?',get:({model}:Scope)=>model.candidates.find(x=>x.id===model.successor)}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'後任の指定・管理できるかの確認・前任の解除と、結果の照会の要求。渡す側は revision と今の資格を確かめ直し、違えば何もせずに Refused と理由を返す。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  openUsers:{note:'利用者の登録へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  choose:{args:['text'],note:'後任を選ぶ。確かめ残しのある人は選べない',run:({model,rows,act}:Methods,user:string)=>{if(user!==model.successor&&rows.find(x=>x.id===user)?.able)act({do:'name',procedure:model.id,user,revision:model.revision})}},
  ask:{args:['ManageStep'],run:({model,act}:Methods,step:'askManage'|'checkManage'|'checkRelease')=>act({do:step,procedure:model.id,revision:model.revision})},
  askRelease:{run:({model,successor,setRequest}:Methods)=>{if(successor&&model.manage.state==='Done')setRequest({id:newId(),kind:'Workbench.AdministratorHandover.ConfirmRelease',args:{procedure:model.id,from:model.from.name,to:successor.name,revision:model.revision}})}},
  act:{args:['Command'],note:'確かめた内容で求める。結果が分からない依頼がある間は、もう一度求めない',run:({pending,execute,setNotice,afterUpdate,children}:Methods,command:Command)=>{
   if(pending.length)return
   const r=execute(command)
   setNotice(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);afterUpdate(()=>children.Body?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。もう一度同じ依頼は出さない',run:({execute,setNotice,afterUpdate,children}:Methods,id:string)=>{
   const r=execute({do:'inquire',request:id})
   setNotice(r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text);afterUpdate(()=>children.Body?.focus())
  }},
  update:{run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({children}:Methods)=>children.Body?.focus()},
  settle:{args:['MessageAnswer'],note:'確認への答え。確認の間に内容が変わっていれば、受ける側が版の違いで断る',run:({request,setRequest,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(to.answer==='confirm')act({do:'release',procedure:request.args.procedure,revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmRelease:{key:'K003',note:'前任の管理の役割を外す前',args:{procedure:'text',from:'text',to:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   str('Workbench.AdministratorHandover.Release.Title',{from:bind('args.from')}),
   str('Workbench.AdministratorHandover.Release.Loss',{to:bind('args.to')}),str('Workbench.AdministratorHandover.Release'))}
 },
 composition:procedure(str('Workbench.Function.Handover'),str('Workbench.Shared.Steps'),[
  {id:'people',title:str('Workbench.AdministratorHandover.Section.People'),content:[
   pairs('HandoverPairs',pair('HandoverId',str('Workbench.AdministratorHandover.Id'),bind('model.id')),pair('From',str('Workbench.AdministratorHandover.From'),bind('model.from.name')),pair('To',str('Workbench.AdministratorHandover.To'),choose(present('successor'),bind('successor.name'),str('Workbench.AdministratorHandover.To.None')))),
   paragraph('PeopleNote',str('Workbench.AdministratorHandover.People.Note')),
   listOf('Candidates',str('Workbench.AdministratorHandover.Candidates'),'rows',str('Workbench.AdministratorHandover.NoCandidates'),{title:bind('x.label'),supporting:choose(present('x.detail'),str('Workbench.AdministratorHandover.Lack',{name:bind('x.detail')}),str('Workbench.AdministratorHandover.Able')),selected:equals('x.id',bind('model.successor')),onSelect:choose('x.able',event('choose',bind('x.id')))},[badge('CandidateState',checkLabel('x.state'),checkTone('x.state'))]),
   when(not('open'),muted('SuccessorFixed',str('Workbench.AdministratorHandover.Successor.Fixed'))),
   when(all('open',present('pending')),muted('SuccessorWait',str('Workbench.AdministratorHandover.Successor.Wait'))),
   when(present('successor'),checkList('SeatChecks',str('Workbench.AdministratorHandover.Seat'),'successor.checks')),
   frame('PeopleActs',row,[button('ToUsers',str('Workbench.AdministratorHandover.ToUsers'),event('openUsers'))])
  ]},
  {id:'manage',title:str('Workbench.AdministratorHandover.Section.Manage'),content:[
   paragraph('ManageNote',str('Workbench.AdministratorHandover.Manage.Note')),
   when(not(present('successor')),muted('ManageFirst',str('Workbench.AdministratorHandover.Manage.First'))),
   {group:[
    pairs('ManagePairs',pair('ManageState',str('Workbench.AdministratorHandover.Manage'),checkLabel('model.manage.state')),{...pair('ManageAt',str('Workbench.AdministratorHandover.Manage.At'),bind('model.manage.at')),when:present('model.manage.at')}),
    when(present('model.manage.detail'),muted('ManageDetail',bind('model.manage.detail'))),
    when(all(free,not(equals('model.manage.state','Done'))),frame('ManageActs',row,[
     button('AskManage',str('Workbench.AdministratorHandover.Manage.Ask'),event('ask','askManage')),
     button('CheckManage',str('Workbench.AdministratorHandover.Manage.Check'),event('ask','checkManage'))
    ]))
   ],when:present('successor')}
  ]},
  {id:'release',title:str('Workbench.AdministratorHandover.Section.Release'),content:[
   when(equals('model.stage','Done'),paragraph('ReleaseDone',str('Workbench.AdministratorHandover.Release.Done'))),
   when(not(equals('model.manage.state','Done')),muted('ReleaseWait',str('Workbench.AdministratorHandover.Release.Wait'))),
   when(all(any(equals('model.stage','Choosing'),equals('model.stage','Verifying')),not(present('pending'))),frame('ReleaseActs',row,[button('Release',str('Workbench.AdministratorHandover.Release'),event('askRelease'),{disabled:not(equals('model.manage.state','Done'))},'Danger')])),
   when(not(equals('model.routes.length',0)),checkList('Routes',str('Workbench.AdministratorHandover.Routes'),'model.routes')),
   when(all(equals('model.stage','Releasing'),not(present('pending'))),frame('RouteActs',row,[button('CheckRelease',str('Workbench.AdministratorHandover.Routes.Check'),event('ask','checkRelease'))])),
   recordList('HandoverRecords',str('Workbench.Shared.Records'),'model.records')
  ]}
 ])
} satisfies ScreenDefinition
