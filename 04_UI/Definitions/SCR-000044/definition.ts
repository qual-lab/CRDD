import {all,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,EmergencyRevocationMethods as Methods,EmergencyRevocationScope as Scope,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000044'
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
const leave=(loss:Value):Placed=>confirm(str('Workbench.Shared.Leave'),loss,choose(equals('args.purpose','SignOut'),str('Workbench.Shared.SignOut'),str('Workbench.Shared.Go')))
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
const newId=()=>'e'+(++issued)
/** 入力を送る依頼か。ほかの依頼が成立しても、書きかけの入力は残す。 */
const sends=(x:Command)=>x.do==='revoke'
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000044',
 name:'EmergencyRevocation',
 types:{
  LeavePurpose:['Move','SignOut'],
  Status:['Ready','Loading','Failure','Denied'],
  Request:{id:'text',label:'text',command:'Command'},
  Target:{id:'text',label:'text',administrator:'boolean',self:'boolean'},
  Stage:['Before','Revoking','Done'],
  // managers は、失効した後に管理できる人がいるか。連絡待ちや確認できないことを、不在の証拠にしない。
  // requested は、開くときに指された対象。対象を選び直しても変えない。
  Model:{status:'Status',revision:'text',stage:'Stage',instructor:'text',targets:'Target[]',requested:'text?',target:'text?',routes:'AdministratorHandover.Check[]',managers:'AdministratorHandover.Check',others:'AdministratorHandover.Check[]',records:'UserManagement.Record[]',requests:'Request[]'},
  Command:[{do:['revoke'],user:'text',basis:'text',revision:'text'},{do:['checkRoutes','checkManagers'],user:'text',revision:'text'},{do:['inquire'],request:'text'}],
  Option:{id:'text',label:'str'},
  CheckStep:['checkRoutes','checkManagers'],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'}
 },
 properties:{
  model:{type:'Model',note:'一件の緊急失効。指示できると確かめた本人にだけ渡す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  arrival:{type:'text?',note:'ユーザー管理から渡された対象'},
  chosen:{type:'text?',state:true,resets:['memoryId'],note:'選び直した対象'},
  basis:{type:'text',state:true,default:'',resets:['memoryId'],note:'失効を決めた根拠'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  targetId:{type:'text',get:({model,chosen,arrival}:Scope)=>model.target??chosen??arrival??''},
  choices:{type:'Option[]',get:({model}:Scope):Scope['choices']=>[{id:'',label:str('Workbench.EmergencyRevocation.Target.None')},...model.targets.map(x=>({id:x.id,label:x.label}))]},
  target:{type:'Target?',get:({model,targetId}:Scope)=>model.targets.find(x=>x.id===targetId)},
  lacks:{type:'boolean',note:'必須の根拠がないことを示すか。空白だけの入力も、ないものとする',get:({checked,basis}:Scope)=>checked&&!basis.trim()},
  written:{type:'boolean',note:'書きかけの根拠か、選び直した対象があるか',get:({model,basis,chosen,arrival}:Scope)=>model.stage==='Before'&&(!!basis||!!chosen&&chosen!==arrival)}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'失効と、反映・管理できる人の確認、結果の照会の要求。渡す側は、指示の権限と対象を確かめ直す。後任がいないことを理由に断らない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  goBack:{note:'元の画面へ戻る要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい'}
 },
 methods:{
  choose:{args:['text'],run:({setChosen}:Methods,id:string)=>setChosen(id)},
  write:{args:['text'],run:({setBasis}:Methods,value:string)=>setBasis(value)},
  clear:{run:({setBasis,setChecked}:Methods)=>{setBasis('');setChecked(false)}},
  check:{args:['CheckStep'],run:({model,act}:Methods,step:'checkRoutes'|'checkManagers')=>{if(model.target)act({do:step,user:model.target,revision:model.revision})}},
  askRevoke:{run:({model,target,basis,pending,setChecked,setRequest}:Methods)=>{
   setChecked(true)
   if(target&&basis.trim()&&!pending.length)setRequest({id:newId(),kind:'Workbench.EmergencyRevocation.ConfirmRevoke',args:{user:target.id,name:target.label,basis:basis.trim(),self:target.self,revision:model.revision}})
  }},
  act:{args:['Command'],note:'確かめた内容で求める。結果が分からない依頼がある間は、もう一度求めない。入力を送る依頼が成立したときだけ、その入力を空にする',run:({pending,execute,setNotice,clear,afterUpdate,children}:Methods,command:Command)=>{
   if(pending.length)return
   const r=execute(command)
   if(r.status==='Done'&&sends(command))clear()
   setNotice(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);afterUpdate(()=>children.Body?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。もう一度同じ依頼は出さない。入力を送った依頼が成立していれば、その入力を空にする',run:({pending,execute,setNotice,clear,afterUpdate,children}:Methods,id:string)=>{
   const sent=pending.find(x=>x.id===id),r=execute({do:'inquire',request:id})
   if(r.status==='Done'&&sent&&sends(sent.command))clear()
   setNotice(r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text);afterUpdate(()=>children.Body?.focus())
  }},
  update:{note:'取り直す。書きかけの入力は残す',run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({children}:Methods)=>children.Body?.focus()},
  unsaved:{public:true,returns:'boolean',note:'書きかけの入力があるか',run:({written}:Methods)=>written},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.EmergencyRevocation.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   const yes=to.answer==='confirm'
   if(request.kind==='Workbench.EmergencyRevocation.LeaveWithInput')decideLeave(request.args.turn,yes)
   else if(yes)act({do:'revoke',user:request.args.user,basis:request.args.basis,revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmRevoke:{key:'K001',note:'失効を求める前',args:{user:'text',name:'text',basis:'text',self:'boolean',revision:'text'},events:asked,priority:'High',composition:confirm(
   str('Workbench.EmergencyRevocation.Revoke.Title',{name:bind('args.name')}),
   str('Workbench.EmergencyRevocation.Revoke.Loss'),str('Workbench.EmergencyRevocation.Revoke'),'Danger',
   [when(bind('args.self'),paragraph('SelfNote',str('Workbench.EmergencyRevocation.Revoke.Self')))])},
  LeaveWithInput:{key:'K003',note:'書きかけの根拠を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.EmergencyRevocation.LeaveLoss'))}
 },
 composition:procedure(str('Workbench.Function.Revocation'),str('Workbench.Shared.Steps'),[
  {id:'target',title:str('Workbench.EmergencyRevocation.Section.Target'),content:[
   paragraph('TargetNote',str('Workbench.EmergencyRevocation.Target.Note')),
   pairs('InstructorPairs',pair('Instructor',str('Workbench.EmergencyRevocation.Instructor'),bind('model.instructor')),{...pair('TargetName',str('Workbench.EmergencyRevocation.Target'),bind('target.label')),when:all(present('target'),not(equals('model.stage','Before')))}),
   {group:[
    field('TargetChoice',str('Workbench.EmergencyRevocation.Target'),'Select.Primary',{value:bind('targetId'),options:bind('choices'),onChange:event('choose'),invalid:all('checked',not(present('target'))),error:choose(all('checked',not(present('target'))),str('Workbench.Shared.Required',{name:str('Workbench.EmergencyRevocation.Target')})),disabled:present('pending')},true),
    field('BasisText',str('Workbench.EmergencyRevocation.Basis'),'TextArea.Primary',{value:bind('basis'),rows:3,onChange:event('write'),invalid:bind('lacks'),error:choose('lacks',str('Workbench.Shared.Required',{name:str('Workbench.EmergencyRevocation.Basis')})),disabled:present('pending'),description:str('Workbench.EmergencyRevocation.Basis.Note')},true),
    frame('RevokeActs',row,[button('Revoke',str('Workbench.EmergencyRevocation.Revoke'),event('askRevoke'),{disabled:present('pending')},'Danger')])
   ],when:equals('model.stage','Before')}
  ]},
  {id:'routes',title:str('Workbench.EmergencyRevocation.Section.Routes'),content:[
   when(equals('model.stage','Before'),paragraph('RoutesWait',str('Workbench.EmergencyRevocation.Routes.Wait'))),
   when(equals('model.stage','Revoking'),paragraph('RoutesPartial',str('Workbench.EmergencyRevocation.Routes.Partial'))),
   when(equals('model.stage','Done'),paragraph('RoutesDone',str('Workbench.EmergencyRevocation.Routes.Done'))),
   when(not(equals('model.routes.length',0)),checkList('Routes',str('Workbench.EmergencyRevocation.Routes'),'model.routes')),
   when(all(equals('model.stage','Revoking'),not(present('pending'))),frame('RouteActs',row,[button('CheckRoutes',str('Workbench.EmergencyRevocation.Routes.Check'),event('check','checkRoutes'))])),
   when(not(equals('model.others.length',0)),checkList('Others',str('Workbench.EmergencyRevocation.Others'),'model.others'))
  ]},
  {id:'managers',title:str('Workbench.EmergencyRevocation.Section.Managers'),content:[
   paragraph('ManagersNote',str('Workbench.EmergencyRevocation.Managers.Note')),
   pairs('ManagersPairs',pair('ManagersState',str('Workbench.EmergencyRevocation.Managers'),choose(equals('model.managers.state','Done'),str('Workbench.EmergencyRevocation.Managers.Yes'),choose(equals('model.managers.state','Blocked'),str('Workbench.EmergencyRevocation.Managers.No'),choose(equals('model.managers.state','Waiting'),str('Workbench.Shared.CheckWaiting'),str('Workbench.Shared.CheckUnknown'))))),{...pair('ManagersAt',str('Workbench.EmergencyRevocation.Managers.At'),bind('model.managers.at')),when:present('model.managers.at')}),
   when(present('model.managers.detail'),paragraph('ManagersDetail',bind('model.managers.detail'))),
   when(equals('model.managers.state','Blocked'),paragraph('Recovery',str('Workbench.EmergencyRevocation.Recovery'))),
   when(all(not(equals('model.stage','Before')),not(present('pending'))),frame('ManagerActs',row,[button('CheckManagers',str('Workbench.EmergencyRevocation.Managers.Check'),event('check','checkManagers'))])),
   recordList('RevocationRecords',str('Workbench.Shared.Records'),'model.records')
  ]}
 ])
} satisfies ScreenDefinition
