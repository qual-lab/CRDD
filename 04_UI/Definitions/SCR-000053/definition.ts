import {all,any,bind,choose,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {ClosureHandoverMethods as Methods,ClosureHandoverScope as Scope,Command,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000053'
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
const newId=()=>'x'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000053',
 name:'ClosureHandover',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  Stage:['Open','Closed'],
  Choice:{id:'text',label:'text'},
  Option:{id:'text',label:'str'},
  WorkState:['Open','HandedOver','Stopped','Unknown'],
  Work:{id:'text',kind:'text',label:'text',state:'WorkState',detail:'text?',taker:'text?',takers:'Choice[]'},
  WorkRow:{id:'text',kind:'text',label:'text',state:'WorkState',detail:'text?',taker:'text?',takers:'Option[]',user:'text'},
  Taker:{work:'text',user:'text'},
  Contact:{id:'text',label:'text',detail:'text'},
  Request:{id:'text',label:'text',command:'Command'},
  // checks は、閉鎖の前に確かめる利用終了・保全・旧い経路。handed は、閉鎖の後の確かめ方を利用者へ渡したと確かめた日時。receipt は閉鎖の控えの番号。
  Model:{status:'Status',revision:'text',stage:'Stage',environment:'text',basis:'text',by:'text',at:'text',checks:'AdministratorHandover.Check[]',works:'Work[]',contacts:'Contact[]',handed:'text?',receipt:'text?',records:'UserManagement.Record[]',requests:'Request[]'},
  Command:[{do:['recheck','hand','close'],revision:'text'},{do:['assign'],work:'text',user:'text',revision:'text'},{do:['checkWork'],work:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'}
 },
 properties:{
  model:{type:'Model',note:'共有環境の閉鎖。管理者にだけ渡す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  chosen:{type:'Taker[]',state:true,default:[],resets:['memoryId'],note:'残務ごとに選んだ、引き受ける人。いまの候補にいる人だけを使う'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  left:{type:'number',note:'引き渡しが終わっていない残務の数',get:({model}:Scope)=>model.works.filter(x=>x.state!=='HandedOver'&&x.state!=='Stopped').length},
  able:{type:'boolean',note:'閉鎖を完了にできるか。未確認が一つでもあれば、完了にしない',get:({model,left}:Scope)=>model.stage==='Open'&&!left&&!!model.handed&&!!model.checks.length&&model.checks.every(x=>x.state==='Done')},
  rows:{type:'WorkRow[]',get:({model,chosen}:Scope):Scope['rows']=>model.works.map(x=>({id:x.id,kind:x.kind,label:x.label,state:x.state,...(x.detail?{detail:x.detail}:{}),...(x.taker?{taker:x.taker}:{}),takers:x.takers.length?[{id:'',label:str('Workbench.ClosureHandover.Taker.None')},...x.takers]:[],user:x.takers.find(t=>chosen.some(c=>c.work===x.id&&c.user===t.id))?.id??''}))}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'閉鎖の前の再確認、残務の引き渡し、確認手段の引き渡し、完了の確定、結果の照会の要求。渡す側は、確定の直前に未確認がないことを確かめ直す。停止や登録解除だけでは完了にしない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  pick:{args:['text','text'],run:({setChosen}:Methods,work:string,user:string)=>setChosen(old=>[...old.filter(x=>x.work!==work),{work,user}])},
  assign:{args:['text'],run:({model,rows,act}:Methods,work:string)=>{const user=rows.find(x=>x.id===work)?.user;if(user)act({do:'assign',work,user,revision:model.revision})}},
  checkWork:{args:['text'],run:({model,act}:Methods,work:string)=>act({do:'checkWork',work,revision:model.revision})},
  recheck:{run:({model,act}:Methods)=>act({do:'recheck',revision:model.revision})},
  hand:{run:({model,act}:Methods)=>act({do:'hand',revision:model.revision})},
  askFinish:{run:({model,able,pending,setRequest}:Methods)=>{if(able&&!pending.length)setRequest({id:newId(),kind:'Workbench.ClosureHandover.ConfirmFinish',args:{environment:model.environment,revision:model.revision}})}},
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
   if(to.answer==='confirm')act({do:'close',revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmFinish:{key:'K003',note:'閉鎖の引き渡しを完了にする前',args:{environment:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   str('Workbench.ClosureHandover.Finish.Title',{environment:bind('args.environment')}),str('Workbench.ClosureHandover.Finish.Loss'),str('Workbench.ClosureHandover.Finish'),'Primary')}
 },
 composition:procedure(str('Workbench.Function.Closure'),str('Workbench.Shared.Steps'),[
  {id:'before',title:str('Workbench.ClosureHandover.Section.Before'),content:[
   pairs('ClosurePairs',pair('Environment',str('Workbench.ClosureHandover.Environment'),bind('model.environment')),pair('Basis',str('Workbench.ClosureHandover.Basis'),bind('model.basis')),pair('DecidedBy',str('Workbench.ClosureHandover.By'),bind('model.by')),pair('DecidedAt',str('Workbench.ClosureHandover.At'),bind('model.at'))),
   checkList('ClosureChecks',str('Workbench.ClosureHandover.Checks'),'model.checks'),
   when(equals('model.stage','Open'),frame('CheckActs',row,[button('Recheck',str('Workbench.ClosureHandover.Recheck'),event('recheck'),{disabled:present('pending')})]))
  ]},
  {id:'works',title:str('Workbench.ClosureHandover.Section.Works'),content:[
   when(equals('rows.length',0),paragraph('NoWorks',str('Workbench.ClosureHandover.NoWorks'))),
   {part:'WorkCard',of:'Container.Card',each:{of:bind('rows'),as:'w',key:bind('w.id')},children:[frame('WorkBody',stack,[
    frame('WorkHead',row,[strong('WorkName',bind('w.label')),badge('WorkState',choose(equals('w.state','HandedOver'),str('Workbench.ClosureHandover.Work.HandedOver'),choose(equals('w.state','Stopped'),str('Workbench.ClosureHandover.Work.Stopped'),choose(equals('w.state','Open'),str('Workbench.ClosureHandover.Work.Open'),str('Workbench.ClosureHandover.Work.Unknown')))),choose(any(equals('w.state','HandedOver'),equals('w.state','Stopped')),'Success','Warning'))]),
    pairs('WorkPairs',pair('WorkId',str('Workbench.ClosureHandover.Work.Id'),bind('w.id')),pair('WorkKind',str('Workbench.ClosureHandover.Work.Kind'),bind('w.kind')),{...pair('WorkTaker',str('Workbench.ClosureHandover.Work.Taker'),bind('w.taker')),when:present('w.taker')}),
    when(present('w.detail'),muted('WorkDetail',bind('w.detail'))),
    when(all(equals('w.state','Open'),equals('w.takers.length',0)),paragraph('NoTakers',str('Workbench.ClosureHandover.NoTakers'))),
    when(all(equals('w.state','Open'),not(equals('w.takers.length',0))),frame('TakerRow',{...row,Align:'End'},[
     field('Taker',str('Workbench.ClosureHandover.Taker'),'Select.Primary',{value:bind('w.user'),options:bind('w.takers'),onChange:event('pick',bind('w.id'),raised()),disabled:present('pending')}),
     button('Assign',str('Workbench.ClosureHandover.Assign'),event('assign',bind('w.id')),{disabled:any(equals('w.user',''),present('pending'))})
    ])),
    when(equals('w.state','Unknown'),frame('WorkActs',row,[button('CheckWork',str('Workbench.ClosureHandover.Work.Check'),event('checkWork',bind('w.id')),{disabled:present('pending')})]))
   ])]}
  ]},
  {id:'after',title:str('Workbench.ClosureHandover.Section.After'),content:[
   paragraph('AfterNote',str('Workbench.ClosureHandover.After')),
   listOf('Contacts',str('Workbench.ClosureHandover.Contacts'),'model.contacts',str('Workbench.ClosureHandover.NoContacts'),{title:bind('x.label'),supporting:bind('x.detail')}),
   pairs('HandPairs',pair('Handed',str('Workbench.ClosureHandover.Handed'),choose(present('model.handed'),bind('model.handed'),str('Workbench.ClosureHandover.Handed.None'))),{...pair('Receipt',str('Workbench.ClosureHandover.Receipt'),bind('model.receipt')),when:present('model.receipt')}),
   {group:[
    when(not('able'),paragraph('NotAble',str('Workbench.ClosureHandover.NotAble'))),
    frame('FinishActs',row,[
     button('Hand',str('Workbench.ClosureHandover.Hand'),event('hand'),{disabled:any(present('pending'),present('model.handed'))}),
     button('Finish',str('Workbench.ClosureHandover.Finish'),event('askFinish'),{disabled:any(not('able'),present('pending'))},'Primary')
    ])
   ],when:equals('model.stage','Open')},
   when(equals('model.stage','Closed'),paragraph('Closed',str('Workbench.ClosureHandover.Closed'))),
   recordList('ClosureRecords',str('Workbench.Shared.Records'),'model.records')
  ]}
 ])
} satisfies ScreenDefinition
