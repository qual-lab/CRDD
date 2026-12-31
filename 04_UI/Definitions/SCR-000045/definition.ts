import {all,any,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,LeavePurpose,Message,MessageAnswer,UserOffboardingMethods as Methods,UserOffboardingScope as Scope} from '@ui/Workbench/screens/SCR-000045'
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
const strong=(id:string,value:Value):Placed=>text(id,'BodyLarge',value,{role:'Strong',weight:'Bold'})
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
const newId=()=>'o'+(++issued)
/** 入力を送る依頼か。ほかの依頼が成立しても、書きかけの入力は残す。 */
const sends=(x:Command)=>x.do==='close'
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000045',
 name:'UserOffboarding',
 types:{
  LeavePurpose:['Move','SignOut'],
  Status:['Ready','Loading','Failure','Denied'],
  Choice:{id:'text',label:'text'},
  WorkState:['Open','HandedOver','Stopped','Unknown'],
  // takers は、いまの権限で引き受けられると確かめた人。taker は引き受けた人。
  Work:{id:'text',kind:'text',label:'text',state:'WorkState',detail:'text?',taker:'text?',takers:'Choice[]'},
  Request:{id:'text',label:'text',command:'Command'},
  Stage:['Before','Closing','Closed'],
  // stage は資格の終了だけを表す。引き渡しは works で別に追う。last は、管理できる最後の管理者か。
  Model:{status:'Status',revision:'text',id:'text',stage:'Stage',user:'Choice',last:'boolean',lastApprover:'boolean',rights:'AdministratorHandover.Check[]',works:'Work[]',records:'UserManagement.Record[]',requests:'Request[]'},
  Command:[{do:['close'],procedure:'text',basis:'text',revision:'text'},{do:['checkRights'],procedure:'text',revision:'text'},{do:['assign'],procedure:'text',work:'text',user:'text',revision:'text'},{do:['checkWork'],procedure:'text',work:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'},
  Taker:{work:'text',user:'text'},
  WorkRow:{id:'text',kind:'text',label:'text',state:'WorkState',detail:'text?',taker:'text?',takers:'Option[]',user:'text'},
  Option:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Model',note:'一人の利用終了。管理者にだけ渡す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  basis:{type:'text',state:true,default:'',resets:['memoryId'],note:'利用終了を決めた根拠'},
  chosen:{type:'Taker[]',state:true,default:[],resets:['memoryId'],note:'残った仕事ごとに選んだ、引き受ける人。いまの候補にいる人だけを使う'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  lacks:{type:'boolean',note:'必須の根拠がないことを示すか。空白だけの入力も、ないものとする',get:({checked,basis}:Scope)=>checked&&!basis.trim()},
  written:{type:'boolean',note:'書きかけの根拠か、まだ引き渡していない人の選択があるか',get:({basis,rows}:Scope)=>!!basis||rows.some(x=>!!x.user&&!x.taker)},
  left:{type:'number',note:'引き渡しが終わっていない仕事の数',get:({model}:Scope)=>model.works.filter(x=>x.state==='Open'||x.state==='Unknown').length},
  rows:{type:'WorkRow[]',get:({model,chosen}:Scope):Scope['rows']=>model.works.map(x=>({id:x.id,kind:x.kind,label:x.label,state:x.state,...(x.detail?{detail:x.detail}:{}),...(x.taker?{taker:x.taker}:{}),takers:x.takers.length?[{id:'',label:str('Workbench.UserOffboarding.Taker.None')},...x.takers]:[],user:x.takers.find(t=>chosen.some(c=>c.work===x.id&&c.user===t.id))?.id??''}))}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'資格の終了と反映の確認、残った仕事の引き渡し、結果の照会の要求。渡す側は、最後の管理者でないことと、引き受ける人のいまの権限を確かめ直す。担当を替えても、閲覧の権限は移さない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  openHandover:{args:['text'],note:'この人の、管理者の交代へ進む要求。利用者の番号を渡す'},
  goBack:{note:'元の画面へ戻る要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい'}
 },
 methods:{
  write:{args:['text'],run:({setBasis}:Methods,value:string)=>setBasis(value)},
  pick:{args:['text','text'],run:({setChosen}:Methods,work:string,user:string)=>setChosen(old=>[...old.filter(x=>x.work!==work),{work,user}])},
  clear:{run:({setBasis,setChecked}:Methods)=>{setBasis('');setChecked(false)}},
  askEnd:{run:({model,basis,pending,setChecked,setRequest}:Methods)=>{
   setChecked(true)
   if(basis.trim()&&!pending.length&&!model.last)setRequest({id:newId(),kind:'Workbench.UserOffboarding.ConfirmEnd',args:{procedure:model.id,name:model.user.label,basis:basis.trim(),revision:model.revision}})
  }},
  checkRights:{run:({model,act}:Methods)=>act({do:'checkRights',procedure:model.id,revision:model.revision})},
  assign:{args:['text'],run:({model,rows,act}:Methods,work:string)=>{const user=rows.find(x=>x.id===work)?.user;if(user)act({do:'assign',procedure:model.id,work,user,revision:model.revision})}},
  checkWork:{args:['text'],run:({model,act}:Methods,work:string)=>act({do:'checkWork',procedure:model.id,work,revision:model.revision})},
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
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.UserOffboarding.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,act}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   const yes=to.answer==='confirm'
   if(request.kind==='Workbench.UserOffboarding.LeaveWithInput')decideLeave(request.args.turn,yes)
   else if(yes)act({do:'close',procedure:request.args.procedure,basis:request.args.basis,revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmEnd:{key:'K001',note:'利用の終了を求める前',args:{procedure:'text',name:'text',basis:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   str('Workbench.UserOffboarding.End.Title',{name:bind('args.name')}),
   str('Workbench.UserOffboarding.End.Loss'),str('Workbench.UserOffboarding.End'))},
  LeaveWithInput:{key:'K003',note:'書きかけの根拠か、引き渡していない人の選択を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.UserOffboarding.LeaveLoss'))}
 },
 composition:procedure(str('Workbench.Function.Offboarding'),str('Workbench.Shared.Steps'),[
  {id:'rights',title:str('Workbench.UserOffboarding.Section.Rights'),content:[
   pairs('EndPairs',pair('EndId',str('Workbench.UserOffboarding.Id'),bind('model.id')),pair('EndUser',str('Workbench.UserOffboarding.User'),bind('model.user.label')),pair('EndState',str('Workbench.UserOffboarding.Rights'),choose(equals('model.stage','Before'),str('Workbench.UserOffboarding.Rights.Before'),choose(equals('model.stage','Closing'),str('Workbench.UserOffboarding.Rights.Closing'),str('Workbench.UserOffboarding.Rights.Closed')))),pair('EndLeft',str('Workbench.UserOffboarding.Left'),choose(equals('left',0),str('Workbench.UserOffboarding.Left.None'),str('Workbench.UserOffboarding.Left.Count',{count:bind('left')})))),
   when(all(equals('model.stage','Closed'),equals('left',0)),paragraph('AllDone',str('Workbench.UserOffboarding.AllDone'))),
   {group:[
    paragraph('LastNote',str('Workbench.UserOffboarding.Last')),
    frame('LastActs',row,[button('ToHandover',str('Workbench.UserOffboarding.ToHandover'),event('openHandover',bind('model.user.id')))])
   ],when:all('model.last',equals('model.stage','Before'))},
   when(bind('model.lastApprover'),paragraph('ApproverNote',str('Workbench.UserOffboarding.LastApprover'))),
   {group:[
    field('EndBasis',str('Workbench.UserOffboarding.Basis'),'TextArea.Primary',{value:bind('basis'),rows:3,onChange:event('write'),disabled:present('pending'),invalid:bind('lacks'),error:choose('lacks',str('Workbench.Shared.Required',{name:str('Workbench.UserOffboarding.Basis')}))},true),
    frame('EndActs',row,[button('End',str('Workbench.UserOffboarding.End'),event('askEnd'),{disabled:present('pending')},'Danger')])
   ],when:all(equals('model.stage','Before'),not('model.last'))},
   when(not(equals('model.rights.length',0)),checkList('Rights',str('Workbench.UserOffboarding.RightsList'),'model.rights')),
   when(all(equals('model.stage','Closing'),not(present('pending'))),frame('RightsActs',row,[button('CheckRights',str('Workbench.UserOffboarding.Rights.Check'),event('checkRights'))]))
  ]},
  {id:'works',title:str('Workbench.UserOffboarding.Section.Works'),content:[
   muted('WorksNote',str('Workbench.UserOffboarding.Works.Note')),
   when(equals('rows.length',0),paragraph('NoWorks',str('Workbench.UserOffboarding.NoWorks'))),
   {part:'WorkCard',of:'Container.Card',each:{of:bind('rows'),as:'w',key:bind('w.id')},children:[frame('WorkBody',stack,[
    frame('WorkHead',row,[strong('WorkName',bind('w.label')),badge('WorkState',choose(equals('w.state','HandedOver'),str('Workbench.UserOffboarding.Work.HandedOver'),choose(equals('w.state','Stopped'),str('Workbench.UserOffboarding.Work.Stopped'),choose(equals('w.state','Open'),str('Workbench.UserOffboarding.Work.Open'),str('Workbench.UserOffboarding.Work.Unknown')))),choose(any(equals('w.state','HandedOver'),equals('w.state','Stopped')),'Success','Warning'))]),
    pairs('WorkPairs',pair('WorkId',str('Workbench.UserOffboarding.Work.Id'),bind('w.id')),pair('WorkKind',str('Workbench.UserOffboarding.Work.Kind'),bind('w.kind')),{...pair('WorkTaker',str('Workbench.UserOffboarding.Work.Taker'),bind('w.taker')),when:present('w.taker')}),
    when(present('w.detail'),muted('WorkDetail',bind('w.detail'))),
    {group:[
     when(equals('w.takers.length',0),paragraph('NoTakers',str('Workbench.UserOffboarding.NoTakers'))),
     when(not(equals('w.takers.length',0)),frame('TakerRow',{...row,Align:'End'},[
      field('Taker',str('Workbench.UserOffboarding.Taker'),'Select.Primary',{value:bind('w.user'),options:bind('w.takers'),onChange:event('pick',bind('w.id'),raised()),disabled:present('pending')}),
      button('Assign',str('Workbench.UserOffboarding.Assign'),event('assign',bind('w.id')),{disabled:any(equals('w.user',''),present('pending'))})
     ]))
    ],when:equals('w.state','Open')},
    when(equals('w.state','Unknown'),frame('WorkActs',row,[button('CheckWork',str('Workbench.UserOffboarding.Work.Check'),event('checkWork',bind('w.id')),{disabled:present('pending')})]))
   ])]}
  ]},
  {id:'records',title:str('Workbench.UserOffboarding.Section.Records'),content:[
   when(not(equals('left',0)),paragraph('LeftNote',str('Workbench.UserOffboarding.Left.Note'))),
   recordList('EndRecords',str('Workbench.Shared.Records'),'model.records')
  ]}
 ])
} satisfies ScreenDefinition
