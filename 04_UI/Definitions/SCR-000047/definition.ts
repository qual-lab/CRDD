import {all,any,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,LeavePurpose,Message,MessageAnswer,RecoveryApprovalMethods as Methods,RecoveryApprovalScope as Scope} from '@ui/Workbench/screens/SCR-000047'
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
const newId=()=>'a'+(++issued)
/** 入力を送る依頼か。ほかの依頼が成立しても、書きかけの入力は残す。 */
const sends=(x:Command)=>x.do==='decide'
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000047',
 name:'RecoveryApproval',
 types:{
  LeavePurpose:['Move','SignOut'],
  Status:['Ready','Loading','Failure','Denied'],
  Verdict:['Approve','Reject'],
  Decision:{id:'text',by:'text',at:'text',approved:'boolean',reason:'text'},
  Application:{id:'text',state:'RecoveryRequest.ApplicationState',applicant:'text',account:'text',role:'text',reason:'text',at:'text',until:'text',needed:'number',decisions:'Decision[]'},
  Request:{id:'text',label:'text',command:'Command'},
  // seat は、承認者としての指定・有効な資格・申請する本人でないこと・利害の衝突がないこと。facts は、付与の前に確かめる事実。
  Model:{status:'Status',revision:'text',environment:'text',approver:'text',seat:'AdministratorHandover.Check[]',application:'Application?',facts:'AdministratorHandover.Check[]',decided:'boolean',requests:'Request[]'},
  Command:[{do:['decide'],verdict:'Verdict',reason:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'}
 },
 properties:{
  model:{type:'Model',note:'前もって指定された承認者へ示す、一件の申請。業務の情報と、管理の画面の内容は渡さない'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  reason:{type:'text',state:true,default:'',resets:['memoryId'],note:'判断の理由'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  seated:{type:'boolean',note:'この申請を判断できるか。確かめられないことは、満たしたことにしない',get:({model}:Scope)=>!!model.seat.length&&model.seat.every(x=>x.state==='Done')},
  open:{type:'boolean',note:'まだ答えていない、進行中の申請か',get:({model}:Scope)=>!!model.application&&model.application.state==='Submitted'&&!model.decided},
  grantable:{type:'boolean',note:'承認してよいと確かめた事実がそろっているか',get:({model}:Scope)=>!!model.facts.length&&model.facts.every(x=>x.state==='Done')},
  approvals:{type:'number',get:({model}:Scope)=>model.application?.decisions.filter(x=>x.approved).length??0},
  lacks:{type:'boolean',note:'必須の理由がないことを示すか。空白だけの入力も、ないものとする',get:({checked,reason}:Scope)=>checked&&!reason.trim()},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({reason}:Scope)=>!!reason}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'承認・却下と、結果の照会の要求。渡す側は、承認者の指定と資格、申請する本人でないこと、管理できる人がいないことを確かめ直す。承認だけでは権限を付けない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい'}
 },
 methods:{
  write:{args:['text'],run:({setReason}:Methods,value:string)=>setReason(value)},
  clear:{run:({setReason,setChecked}:Methods)=>{setReason('');setChecked(false)}},
  askDecide:{args:['Verdict'],run:({model,seated,open,grantable,reason,pending,setChecked,setRequest}:Methods,verdict:'Approve'|'Reject')=>{
   setChecked(true)
   if(model.application&&seated&&open&&!pending.length&&reason.trim()&&(verdict==='Reject'||grantable))setRequest({id:newId(),kind:'Workbench.RecoveryApproval.ConfirmDecision',args:{verdict,name:model.application.applicant,application:model.application.id,reason:reason.trim(),revision:model.revision}})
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
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.RecoveryApproval.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   const yes=to.answer==='confirm'
   if(request.kind==='Workbench.RecoveryApproval.LeaveWithInput')decideLeave(request.args.turn,yes)
   else if(yes)act({do:'decide',verdict:request.args.verdict,reason:request.args.reason,revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmDecision:{key:'K003',note:'承認か却下を確定する前',args:{verdict:'Verdict',name:'text',application:'text',reason:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   choose(equals('args.verdict','Approve'),str('Workbench.RecoveryApproval.Approve.Title',{name:bind('args.name')}),str('Workbench.RecoveryApproval.Reject.Title',{name:bind('args.name')})),
   choose(equals('args.verdict','Approve'),str('Workbench.RecoveryApproval.Approve.Loss',{id:bind('args.application')}),str('Workbench.RecoveryApproval.Reject.Loss',{id:bind('args.application')})),
   choose(equals('args.verdict','Approve'),str('Workbench.RecoveryApproval.Approve'),str('Workbench.RecoveryApproval.Reject')),'Primary')},
  LeaveWithInput:{key:'K002',note:'書きかけの理由を残したまま、離れるかログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.RecoveryApproval.LeaveLoss'))}
 },
 composition:limited(str('Workbench.Function.RecoveryApproval'),str('Workbench.Shared.Steps'),[
  {id:'seat',title:str('Workbench.RecoveryApproval.Section.Seat'),content:[
   paragraph('SeatNote',str('Workbench.RecoveryApproval.Seat.Note')),
   pairs('SeatPairs',pair('SeatEnvironment',str('Workbench.RecoveryApproval.Environment'),bind('model.environment')),pair('Approver',str('Workbench.RecoveryApproval.Approver'),bind('model.approver'))),
   checkList('SeatChecks',str('Workbench.RecoveryApproval.Seat'),'model.seat'),
   when(not('seated'),paragraph('NotSeated',str('Workbench.RecoveryApproval.NotSeated')))
  ]},
  {id:'application',title:str('Workbench.RecoveryApproval.Section.Application'),content:[
   when(not(present('model.application')),muted('NoApplication',str('Workbench.RecoveryApproval.NoApplication'))),
   {group:[
    pairs('ApplicationPairs',pair('ApplicationId',str('Workbench.RecoveryApproval.ApplicationId'),bind('model.application.id')),pair('Applicant',str('Workbench.RecoveryApproval.Applicant'),bind('model.application.applicant')),pair('ApplicantAccount',str('Workbench.RecoveryApproval.Account'),bind('model.application.account')),pair('Role',str('Workbench.RecoveryApproval.Role'),bind('model.application.role')),pair('AppliedAt',str('Workbench.RecoveryApproval.AppliedAt'),bind('model.application.at')),pair('Until',str('Workbench.RecoveryApproval.Until'),bind('model.application.until'))),
    pair('AppliedReason',str('Workbench.RecoveryApproval.Applied.Reason'),bind('model.application.reason')),
    checkList('Facts',str('Workbench.RecoveryApproval.Facts'),'model.facts')
   ],when:present('model.application')}
  ]},
  {id:'decide',title:str('Workbench.RecoveryApproval.Section.Decide'),content:[
   when(present('model.application'),pairs('DecisionPairs',pair('Needed',str('Workbench.RecoveryApproval.Needed'),str('Workbench.RecoveryApproval.Needed.Count',{needed:bind('model.application.needed'),count:bind('approvals')})))),
   when(equals('model.application.state','Expired'),paragraph('Expired',str('Workbench.RecoveryApproval.Expired'))),
   when(equals('model.application.state','Stopped'),paragraph('Stopped',str('Workbench.RecoveryApproval.Stopped'))),
   when(all('open','seated',not('grantable')),paragraph('NotGrantable',str('Workbench.RecoveryApproval.NotGrantable'))),
   {group:[
    field('ReasonText',str('Workbench.RecoveryApproval.Reason'),'TextArea.Primary',{value:bind('reason'),rows:3,onChange:event('write'),disabled:present('pending'),invalid:bind('lacks'),error:choose('lacks',str('Workbench.Shared.Required',{name:str('Workbench.RecoveryApproval.Reason')}))},true),
    frame('DecideActs',row,[button('Reject',str('Workbench.RecoveryApproval.Reject'),event('askDecide','Reject'),{disabled:present('pending')}),button('Approve',str('Workbench.RecoveryApproval.Approve'),event('askDecide','Approve'),{disabled:any(present('pending'),not('grantable'))},'Primary')])
   ],when:all('open','seated')},
   when(present('model.application'),listOf('Decisions',str('Workbench.RecoveryApproval.Decisions'),'model.application.decisions',str('Workbench.RecoveryApproval.NoDecisions'),{title:choose('x.approved',str('Workbench.RecoveryApproval.Decision.Approved',{by:bind('x.by')}),str('Workbench.RecoveryApproval.Decision.Rejected',{by:bind('x.by')})),overline:bind('x.at'),supporting:bind('x.reason')})),
   when(bind('model.decided'),paragraph('Decided',str('Workbench.RecoveryApproval.Decided')))
  ]}
 ])
} satisfies ScreenDefinition
