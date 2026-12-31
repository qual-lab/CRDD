import {all,any,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,Message,MessageAnswer,RecoveryAcceptanceMethods as Methods,RecoveryAcceptanceScope as Scope} from '@ui/Workbench/screens/SCR-000048'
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
const limited=(name:Str,label:Str,list:Parameters<typeof sections>[3]):Placed=>({group:[
 stepped(name,label,list,[unsettled(),outcome]),
 messages('request',event('settle',raised(0)))
]})
let issued=0
/** 要求ごとの番号。同じ内容の確認を続けて出しても、別の要求として扱う。 */
const newId=()=>'c'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000048',
 name:'RecoveryAcceptance',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  Stage:['Before','Granted','Complete'],
  Request:{id:'text',label:'text',command:'Command'},
  // checks は、引き受ける直前に確かめ直す条件。routes は、前の管理者の権限の失効と、新しい権限の反映。manage は、実際に管理できるか。
  Model:{status:'Status',revision:'text',stage:'Stage',environment:'text',person:'text',account:'text',application:'RecoveryRequest.Application?',checks:'AdministratorHandover.Check[]',routes:'AdministratorHandover.Check[]',manage:'AdministratorHandover.Check',requests:'Request[]'},
  Command:[{do:['recheck','accept','checkRoutes','checkManage'],revision:'text'},{do:['inquire'],request:'text'}],
  Step:['recheck','checkRoutes','checkManage'],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'}
 },
 properties:{
  model:{type:'Model',note:'承認された本人へ示す、一件の引き受け。業務の情報は渡さない'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  able:{type:'boolean',note:'いま引き受けられるか',get:({model}:Scope)=>model.stage==='Before'&&model.application?.state==='Approved'&&!!model.checks.length&&model.checks.every(x=>x.state==='Done')}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'条件の再確認・引き受け・反映と管理可否の確認、結果の照会の要求。渡す側は、付与の直前に、管理できる人の復帰・承認の有効性・本人を確かめ直す。変わっていれば付与せずに Refused と理由を返す。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  finish:{note:'引き受けを終え、利用開始へ進む要求。作業先の権限は、別に確かめる'},
 },
 methods:{
  step:{args:['Step'],run:({model,act}:Methods,to:'recheck'|'checkRoutes'|'checkManage')=>act({do:to,revision:model.revision})},
  askAccept:{run:({model,able,pending,setRequest}:Methods)=>{if(able&&!pending.length)setRequest({id:newId(),kind:'Workbench.RecoveryAcceptance.ConfirmAccept',args:{environment:model.environment,revision:model.revision}})}},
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
  settle:{args:['MessageAnswer'],note:'確認への答え。確認の間に条件が変わっていれば、受ける側が断る',run:({request,setRequest,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(to.answer==='confirm')act({do:'accept',revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmAccept:{key:'K001',note:'管理の権限を引き受ける前',args:{environment:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   str('Workbench.RecoveryAcceptance.Accept.Title',{environment:bind('args.environment')}),
   str('Workbench.RecoveryAcceptance.Accept.Loss'),str('Workbench.RecoveryAcceptance.Accept'),'Primary')}
 },
 composition:limited(str('Workbench.Function.RecoveryAcceptance'),str('Workbench.Shared.Steps'),[
  {id:'person',title:str('Workbench.RecoveryAcceptance.Section.Person'),content:[
   pairs('AcceptPairs',pair('AcceptEnvironment',str('Workbench.RecoveryAcceptance.Environment'),bind('model.environment')),pair('AcceptPerson',str('Workbench.RecoveryAcceptance.Person'),bind('model.person')),pair('AcceptAccount',str('Workbench.RecoveryAcceptance.Account'),bind('model.account')),{...pair('AcceptApplication',str('Workbench.RecoveryAcceptance.ApplicationId'),bind('model.application.id')),when:present('model.application')},{...pair('AcceptUntil',str('Workbench.RecoveryAcceptance.Until'),bind('model.application.until')),when:present('model.application')}),
   when(not(present('model.application')),paragraph('NoApplication',str('Workbench.RecoveryAcceptance.NoApplication'))),
   when(equals('model.application.state','Submitted'),paragraph('NotApproved',str('Workbench.RecoveryAcceptance.NotApproved'))),
   when(equals('model.application.state','Expired'),paragraph('Expired',str('Workbench.RecoveryAcceptance.Expired'))),
   when(equals('model.application.state','Stopped'),paragraph('Stopped',str('Workbench.RecoveryAcceptance.Stopped'))),
   checkList('AcceptChecks',str('Workbench.RecoveryAcceptance.Checks'),'model.checks'),
   when(all(equals('model.stage','Before'),equals('model.application.state','Approved')),frame('AcceptActs',row,[
    button('Recheck',str('Workbench.RecoveryAcceptance.Recheck'),event('step','recheck'),{disabled:present('pending')}),
    button('Accept',str('Workbench.RecoveryAcceptance.Accept'),event('askAccept'),{disabled:any(not('able'),present('pending'))},'Primary')
   ]))
  ]},
  {id:'routes',title:str('Workbench.RecoveryAcceptance.Section.Routes'),content:[
   when(equals('model.stage','Before'),muted('RoutesWait',str('Workbench.RecoveryAcceptance.Routes.Wait'))),
   when(not(equals('model.routes.length',0)),checkList('AcceptRoutes',str('Workbench.RecoveryAcceptance.Routes'),'model.routes')),
   when(all(equals('model.stage','Granted'),not(present('pending'))),frame('RouteActs',row,[button('CheckRoutes',str('Workbench.RecoveryAcceptance.Routes.Check'),event('step','checkRoutes'))]))
  ]},
  {id:'manage',title:str('Workbench.RecoveryAcceptance.Section.Manage'),content:[
   pairs('ManagePairs',pair('ManageState',str('Workbench.RecoveryAcceptance.Manage'),checkLabel('model.manage.state')),{...pair('ManageAt',str('Workbench.RecoveryAcceptance.Manage.At'),bind('model.manage.at')),when:present('model.manage.at')}),
   when(present('model.manage.detail'),muted('ManageDetail',bind('model.manage.detail'))),
   when(all(equals('model.stage','Granted'),not(present('pending')),not(equals('model.manage.state','Done'))),frame('ManageActs',row,[button('CheckManage',str('Workbench.RecoveryAcceptance.Manage.Check'),event('step','checkManage'))])),
   when(equals('model.stage','Complete'),paragraph('Complete',str('Workbench.RecoveryAcceptance.Complete'))),
   when(equals('model.stage','Complete'),frame('FinishActs',row,[button('Finish',str('Workbench.RecoveryAcceptance.Finish'),event('finish'))]))
  ]}
 ])
} satisfies ScreenDefinition
