import {all,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,LeavePurpose,Message,MessageAnswer,RecoveryRequestMethods as Methods,RecoveryRequestScope as Scope} from '@ui/Workbench/screens/SCR-000046'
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
const newId=()=>'q'+(++issued)
/** 入力を送る依頼か。ほかの依頼が成立しても、書きかけの入力は残す。 */
const sends=(x:Command)=>x.do==='apply'
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
/** 申請の状態の名前。 */
const stageName=choose(equals('model.application.state','Submitted'),str('Workbench.RecoveryRequest.Stage.Submitted'),choose(equals('model.application.state','Approved'),str('Workbench.RecoveryRequest.Stage.Approved'),choose(equals('model.application.state','Rejected'),str('Workbench.RecoveryRequest.Stage.Rejected'),choose(equals('model.application.state','Expired'),str('Workbench.RecoveryRequest.Stage.Expired'),choose(equals('model.application.state','Stopped'),str('Workbench.RecoveryRequest.Stage.Stopped'),str('Workbench.RecoveryRequest.Stage.Granted'))))))
export default {
 id:'SCR-000046',
 name:'RecoveryRequest',
 types:{
  LeavePurpose:['Move','SignOut'],
  Status:['Ready','Loading','Failure','Denied'],
  ApplicationState:['Submitted','Approved','Rejected','Expired','Stopped','Granted'],
  // 承認した人の名前と理由は、申請した本人には渡さない。until は、この期限までに引き受けなければ使えなくなる時。
  Application:{id:'text',state:'ApplicationState',applicant:'text',account:'text',role:'text',reason:'text',at:'text',until:'text',needed:'number'},
  Request:{id:'text',label:'text',command:'Command'},
  // checks は、管理できる人がいないこと・本人による回復ができないこと・申請する人の本人確認。
  Model:{status:'Status',revision:'text',environment:'text',person:'text',account:'text',checks:'AdministratorHandover.Check[]',application:'Application?',contact:'text',requests:'Request[]'},
  Command:[{do:['apply'],reason:'text',revision:'text'},{do:['withdraw'],revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'}
 },
 properties:{
  model:{type:'Model',note:'この本人の申請と、申請できるかの確認。業務の情報・ほかの利用者・件数は渡さない'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  reason:{type:'text',state:true,default:'',resets:['memoryId'],note:'引き継ぎが必要な理由'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  open:{type:'boolean',note:'進行中の申請があるか',get:({model}:Scope)=>model.application?.state==='Submitted'||model.application?.state==='Approved'},
  able:{type:'boolean',note:'いま申請できるか。確かめられないことと、確認が渡っていないことを、満たしたことにしない',get:({model,open}:Scope)=>!open&&model.application?.state!=='Granted'&&!!model.checks.length&&model.checks.every(x=>x.state==='Done')},
  lacks:{type:'boolean',note:'必須の理由がないことを示すか。空白だけの入力も、ないものとする',get:({checked,reason}:Scope)=>checked&&!reason.trim()},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({reason}:Scope)=>!!reason}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'申請・取り下げと、結果の照会の要求。渡す側は、本人と、申請できる条件を確かめ直す。申請だけでは、登録も権限も作らない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  accept:{note:'承認された申請の、引き受けの画面へ進む要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい'}
 },
 methods:{
  write:{args:['text'],run:({setReason}:Methods,value:string)=>setReason(value)},
  clear:{run:({setReason,setChecked}:Methods)=>{setReason('');setChecked(false)}},
  apply:{run:({model,able,reason,setChecked,act}:Methods)=>{setChecked(true);if(able&&reason.trim())act({do:'apply',reason:reason.trim(),revision:model.revision})}},
  askWithdraw:{run:({model,setRequest}:Methods)=>{if(model.application)setRequest({id:newId(),kind:'Workbench.RecoveryRequest.ConfirmWithdraw',args:{application:model.application.id,revision:model.revision}})}},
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
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.RecoveryRequest.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   const yes=to.answer==='confirm'
   if(request.kind==='Workbench.RecoveryRequest.LeaveWithInput')decideLeave(request.args.turn,yes)
   else if(yes)act({do:'withdraw',revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmWithdraw:{key:'K003',note:'申請を取り下げる前',args:{application:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   str('Workbench.RecoveryRequest.Withdraw.Title',{id:bind('args.application')}),str('Workbench.RecoveryRequest.Withdraw.Loss'),str('Workbench.RecoveryRequest.Withdraw'))},
  LeaveWithInput:{key:'K002',note:'書きかけの理由を残したまま、離れるかログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.RecoveryRequest.LeaveLoss'))}
 },
 composition:limited(str('Workbench.Function.RecoveryRequest'),str('Workbench.Shared.Steps'),[
  {id:'person',title:str('Workbench.RecoveryRequest.Section.Person'),content:[
   paragraph('PersonNote',str('Workbench.RecoveryRequest.Person.Note')),
   pairs('PersonPairs',pair('Environment',str('Workbench.RecoveryRequest.Environment'),bind('model.environment')),pair('Person',str('Workbench.RecoveryRequest.Person'),bind('model.person')),pair('Account',str('Workbench.RecoveryRequest.Account'),bind('model.account'))),
   checkList('Conditions',str('Workbench.RecoveryRequest.Conditions'),'model.checks')
  ]},
  {id:'apply',title:str('Workbench.RecoveryRequest.Section.Apply'),content:[
   pairs('ScopePairs',pair('Scope',str('Workbench.RecoveryRequest.Scope'),str('Workbench.RecoveryRequest.Scope.Administrator')),pair('ScopeOut',str('Workbench.RecoveryRequest.Scope.Out'),str('Workbench.RecoveryRequest.Scope.OutText'))),
   when(all(not('able'),not('open'),not(equals('model.application.state','Granted'))),paragraph('Unable',str('Workbench.RecoveryRequest.Unable'))),
   when(bind('open'),paragraph('Already',str('Workbench.RecoveryRequest.Already'))),
   {group:[
    field('ReasonText',str('Workbench.RecoveryRequest.Reason'),'TextArea.Primary',{value:bind('reason'),rows:4,onChange:event('write'),disabled:present('pending'),invalid:bind('lacks'),error:choose('lacks',str('Workbench.Shared.Required',{name:str('Workbench.RecoveryRequest.Reason')})),description:str('Workbench.RecoveryRequest.Reason.Note')},true),
    frame('ApplyActs',row,[button('Apply',str('Workbench.RecoveryRequest.Apply'),event('apply'),{disabled:present('pending')},'Primary')])
   ],when:bind('able')}
  ]},
  {id:'receipt',title:str('Workbench.RecoveryRequest.Section.Receipt'),content:[
   when(not(present('model.application')),muted('NoApplication',str('Workbench.RecoveryRequest.NoApplication'))),
   {group:[
    pairs('ReceiptPairs',pair('ApplicationId',str('Workbench.RecoveryRequest.ApplicationId'),bind('model.application.id')),pair('ApplicationState',str('Workbench.RecoveryRequest.State'),stageName),pair('AppliedAt',str('Workbench.RecoveryRequest.AppliedAt'),bind('model.application.at')),pair('Until',str('Workbench.RecoveryRequest.Until'),bind('model.application.until'))),
    pair('AppliedReason',str('Workbench.RecoveryRequest.Reason'),bind('model.application.reason')),
    frame('ReceiptActs',row,[
     when(equals('model.application.state','Approved'),button('Accept',str('Workbench.RecoveryRequest.Accept'),event('accept'),undefined,'Primary')),
     when(all('open',not(present('pending'))),button('Withdraw',str('Workbench.RecoveryRequest.Withdraw'),event('askWithdraw')))
    ])
   ],when:present('model.application')},
   paragraph('ContactNote',str('Workbench.RecoveryRequest.Contact',{to:bind('model.contact')}))
  ]}
 ])
} satisfies ScreenDefinition
