import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,ActionItemsMethods as Methods,ActionItemsScope as Scope,Choice,Form,Group,GroupId,Input,Terms} from '@ui/Workbench/screens/SCR-000027'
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
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const groups:Readonly<Record<GroupId,Readonly<{label:Str;tone:'Warning'|'Accent'|'Success'|'Quiet'}>>>={
 Reported:{label:str('Workbench.Homework.Group.Reported'),tone:'Warning'},
 Doing:{label:str('Workbench.Homework.Group.Doing'),tone:'Accent'},
 Confirmed:{label:str('Workbench.Homework.Group.Confirmed'),tone:'Accent'},
 Unknown:{label:str('Workbench.Homework.Group.Unknown'),tone:'Warning'},
 Done:{label:str('Workbench.Homework.Group.Done'),tone:'Success'}
}
const order=Object.keys(groups) as GroupId[]
const short=(iso:string)=>{const [,m,d]=iso.split('-');return Number(m)+'/'+Number(d)}
const two=(n:number)=>String(n).padStart(2,'0')
const name=str('Workbench.Function.Homework'),undecided=str('Workbench.Homework.Undecided')
const empty:Terms={turn:0,query:'',scope:'',state:'open',order:''}
const blank:Input={text:'',note:'',topic:'',requester:'',assignee:'',due:'',condition:'',source:''}
const same=(a:Input,b:Input)=>(Object.keys(a) as (keyof Input)[]).every(k=>a[k]===b[k])
/** 選択肢の値を、出所の議題へ直す。 */
const sourceOf=(value:string)=>{const [meeting='',agenda='']=value.split('/');return {meeting,agenda}}
const input=(id:string,label:Str,of:string,key:keyof Input,props:Box={},required=false):Placed=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},required)
/** 空のまま保存しようとした欄の誤り。 */
const missing=(key:string,label:Str):Box=>({invalid:bind('lacks.'+key),error:choose('lacks.'+key,str('Workbench.Shared.Required',{name:label}))})
/** 選んだ宿題を示しているか。新しい宿題を書く間は、選択中の宿題の名前を示さない。 */
const existing=all(present('action'),not(equals('form.mode','Create')))
const editable=bind('model.permitted.write'),closed=not(present('form')),ready=equals('model.status','Ready')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.Homework.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 when(not(equals('shown.length',0)),{part:'Homework',of:'List.Section',props:{label:str('Workbench.Homework.List'),sections:repeat({of:bind('groups'),as:'g',key:bind('g.id')},{id:bind('g.id'),name:bind('g.label'),count:{shown:bind('g.count'),total:bind('g.count')},children:nodes({
  part:'HomeworkItem',of:'ListItem.Primary',each:{of:bind('g.rows'),as:'x',key:bind('x.id')},props:{title:bind('x.title'),overline:bind('x.label'),supporting:bind('x.note'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{trailing:[{...badge('Late',bind('x.due'),bind('x.tone'),'Outlined'),when:present('x.due')}]}
 })})}}),
 when(equals('shown.length',0),state('NoHomework',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.Homework.NoMatch'),str('Workbench.Homework.None')),choose('filtered',str('Workbench.Homework.NoMatchAdvice'),str('Workbench.Homework.NoneAdvice'))))
]}
const editor:Placed={part:'Editor',of:'Frame.Primary',when:present('form'),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',bind('formTitle')),
 when(equals('form.mode','Report'),input('NewReport',str('Workbench.Homework.Report.Text'),'TextArea.Primary','text',{rows:5,...missing('text',str('Workbench.Homework.Report.Text'))},true)),
 {group:[
  {part:'Confirming',of:'Container.Card',children:[frame('ConfirmingBody',{Gap:'L2'},[secondary('ConfirmingBy',bind('confirming.head')),paragraph('ConfirmingText',bind('confirming.text'))])]},
  input('ConfirmNote',str('Workbench.Homework.Confirm.Note'),'TextArea.Primary','note',{rows:3}),
  secondary('ConfirmAdvice',str('Workbench.Homework.Confirm.Advice'))
 ],when:equals('form.mode','Confirm')},
 {group:[
  input('NewTopic',str('Workbench.Homework.Topic'),'Select.Primary','topic',{options:bind('topicOptions'),...missing('topic',str('Workbench.Homework.Topic'))},true),
  input('NewText',str('Workbench.Homework.Text'),'TextArea.Primary','text',{rows:3,...missing('text',str('Workbench.Homework.Text'))},true),
  input('NewRequester',str('Workbench.Homework.Requester'),'Select.Primary','requester',{options:bind('people')}),
  input('NewAssignee',str('Workbench.Homework.Assignee'),'Select.Primary','assignee',{options:bind('assignees')}),
  input('NewDue',str('Workbench.Homework.Due'),'DateField.Date','due'),
  input('NewCondition',str('Workbench.Homework.Condition'),'TextField.Primary','condition'),
  input('NewSource',str('Workbench.Homework.Source'),'Select.Primary','source',{options:bind('sources')})
 ],when:equals('form.mode','Create')},
 failure,
 frame('EditorActs',{...row,Justify:'End'},[
  button('CancelEdit',str('Standard.Action.Cancel'),event('askClose')),
  button('SaveEdit',choose(equals('form.mode','Confirm'),str('Workbench.Homework.Confirm.Run'),choose(equals('form.mode','Report'),str('Workbench.Homework.Report.Run'),str('Workbench.Homework.Create.Run'))),event('save'),{disabled:bind('unsure')},'Primary')
 ])
]}
const reading:Placed={...sections('HomeworkSections',str('Workbench.Homework.Sections'),bind('selectedId'),[
 {id:'promise',title:str('Workbench.Homework.Section.Promise'),content:[
  pairs('PromisePairs',pair('PromiseRequester',str('Workbench.Homework.Requester'),bind('action.requester')),pair('PromiseOwner',str('Workbench.Homework.Assignee'),bind('owner')),pair('PromiseDue',str('Workbench.Homework.DueShort'),bind('due')),pair('PromiseWhen',str('Workbench.Homework.When'),bind('action.when')),{...pair('PromiseDone',str('Workbench.Homework.Finished'),str('Workbench.Homework.FinishedBy',{when:bind('action.done.when'),by:bind('action.done.by')})),when:present('action.done')}),
  pair('PromiseCondition',str('Workbench.Homework.Condition'),bind('condition')),
  listOf('Related',str('Workbench.Homework.Related'),'related',str('Workbench.Homework.NoRelated'),{title:bind('x.title'),overline:bind('x.label'),chevron:true,onSelect:event('leave',bind('x.to'),'promise')})
 ]},
 {id:'reports',title:str('Workbench.Homework.Section.Reports'),content:[
  when(not(equals('older',0)),secondary('Older',str('Workbench.Homework.Older',{count:bind('older')}))),
  when(equals('reports.length',0),state('NoReports','Empty',str('Workbench.Homework.NoReports'))),
  {part:'Report',of:'Frame.Primary',each:{of:bind('reports'),as:'r',key:bind('r.id')},props:{role:'Group',label:bind('r.name')},appearance:{Container:{WidthMode:'Fill'}},children:[{part:'ReportCard',of:'Container.Card',children:[frame('ReportBody',{Gap:'L4',WidthMode:'Fill'},[
   frame('ReportHead',line,[
    frame('ReportNames',row,[text('ReportName','BodyMedium',bind('r.name'),{weight:'Bold'}),{...badge('Aimed',str('Workbench.Homework.Aimed'),'Accent','Outlined'),when:equals('r.no',bind('aimed'))},badge('ReportState',bind('r.state'),bind('r.tone'))]),
    secondary('ReportBy',bind('r.by'))
   ]),
   paragraph('ReportText',bind('r.text')),
   {...secondary('ReportAck',bind('r.ack')),when:present('r.ack')},
   {...paragraph('ReportNote',bind('r.note')),when:present('r.note')},
   {...frame('ReportActs',row,[button('Confirm',str('Workbench.Homework.Confirm',{name:bind('r.name')}),event('openConfirm',bind('r.no')),undefined,'Primary')]),when:all('r.confirmable',closed)}
  ])]}]}
 ]},
 {id:'meetings',title:str('Workbench.Homework.Section.Meetings'),content:[listOf('Meetings',str('Workbench.Homework.Section.Meetings'),'met',str('Workbench.Homework.NoMeetings'),{title:bind('x.title'),overline:nodes(text('MeetingId','BodyMedium',bind('x.id'),{tone:'Muted'})),supporting:bind('x.note'),chevron:true,onSelect:event('leave',bind('x.to'),'meetings')})]}
]),when:all(present('action'),closed)}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.Homework.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...frame('DetailNames',row,[identifier('DetailId',bind('heading')),badge('DetailState',bind('stateLabel'),bind('stateTone'))]),when:existing},
  frame('DetailActs',{...row,Gap:'L3'},[
   {group:[
    when(bind('reportable'),button('AddReport',str('Workbench.Homework.Report.Add'),event('openForm','Report'),undefined,'Primary')),
    when(bind('finishable'),button('Finish',str('Workbench.Homework.Finish'),event('askFinish')))
   ],when:all(present('action'),closed)}
  ])
 ]),
 when(existing,text('DetailTitle','HeadingSmall',bind('action.text'),{role:'Heading2',tone:'Strong'})),
 when(all(not(editable),present('action')),secondary('ReadOnly',str('Workbench.Shared.ReadOnly'))),
 when(all('retained',existing),secondary('Retained',str('Workbench.Shared.Retained'))),
 unsettled(),outcome
])]},children:[
 editor,reading,
 when(all(not(present('action')),closed),state('NoAction',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.Homework.Unselected'),str('Workbench.Shared.Missing',{id:bind('heading')})),choose(equals('selectedId',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
export default {
 id:'SCR-000027',
 name:'ActionItems',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  GroupId:order,
  Arrival:{turn:'number',item:'text',part:'text?'},
  // scope は、空ならすべて、owner・requester なら自分の役割、person: なら担当者の名前。
  Terms:{turn:'number',query:'text',scope:'text',state:'text',order:'text'},
  TermPart:['query','scope','state','order'],
  FormMode:['Report','Confirm','Create'],
  // target は宿題の番号。作成では空。
  Form:{mode:'FormMode',target:'text',report:'number?'},
  Input:{text:'text',note:'text',topic:'text',requester:'text',assignee:'text',due:'text',condition:'text',source:'text'},
  InputPart:Object.keys(blank) as (keyof Input)[],
  Lacks:{text:'boolean',topic:'boolean'},
  Row:{id:'text',title:'text',label:'str',note:'str',due:'str?',tone:'Badge.BadgeTone'},
  Group:{id:'GroupId',label:'str',count:'number',rows:'Row[]'},
  Shown:{id:'text',no:'number',name:'str',text:'text',by:'str',state:'str',tone:'Badge.BadgeTone',ack:'str?',note:'text?',confirmable:'boolean'},
  Glance:{head:'str',text:'text'},
  Related:{id:'text',title:'text',label:'str',to:'Topics.Reference'},
  Gathering:{id:'text',title:'text',note:'text',to:'Topics.Reference'},
  Result:{target:'text',text:'str'},
  Spot:{id:'text',section:'text',row:'text'},
  Choice:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Topics.Model',note:'トピック・宿題・会議の記録。トピック（SCR-000026）と同じ値を渡す'},
  arrival:{type:'Arrival?',note:'別の画面から渡された宿題。turn が変わったときだけ選び直す。part は、報告（report:番号）'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ宿題'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた宿題の番号。新しい宿題が着くまで、利用者の選択を使う'},
  given:{type:'Terms?',state:true,remember:'memoryId',note:'利用者が決めた条件'},
  spot:{type:'Spot?',state:true,remember:'memoryId',note:'参照先へ移る前に読んでいた節。戻ったときに同じ所から続ける'},
  form:{type:'Form?',state:true,resets:['memoryId'],note:'開いている入力の欄'},
  input:{type:'Input',state:true,initial:()=>blank,resets:['memoryId']},
  inputBase:{type:'Input',state:true,initial:()=>blank,resets:['memoryId'],note:'欄を開いたときの内容。入力があるかを照らす'},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'保存できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの欄から出した、結果が分からない依頼の番号。この依頼の結果だけで、欄を閉じる'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  terms:{type:'Terms',note:'新しい対象が着いたら、その対象を一覧で見失わないよう条件を外す',get:({arrival,given}:Scope)=>given&&given.turn===(arrival?.turn??0)?given:arrival?{...empty,state:''}:empty},
  filtered:{type:'boolean',get:({terms}:Scope)=>!!(terms.query||terms.scope||terms.state!=='open')},
  shown:{type:'Topics.Action[]',note:'条件に合う宿題',get:({model,terms:{query,scope,state:at,order:by}}:Scope)=>{
   const q=query.trim().toLowerCase(),me=model.me,open=(a:Action)=>!a.done
   return model.actions.filter(a=>(!q||('#'+a.id+' '+a.text+' '+(a.topic??'')).toLowerCase().includes(q))
    &&(!scope||(scope==='owner'?a.owner===me:scope==='requester'?a.requester===me:'person:'+a.owner===scope))
    &&(!at||(at==='open'?open(a):groupOf(a,model.requests)===at)))
    .sort((a,b)=>by==='new'?b.when.localeCompare(a.when):(a.due??'9').localeCompare(b.due??'9')||Number(a.id)-Number(b.id))
  }},
  groups:{type:'Group[]',note:'状態ごとのまとまり。0件のまとまりは示さない',get:({shown,model}:Scope):readonly Group[]=>order.flatMap(id=>{
   const list=shown.filter(a=>groupOf(a,model.requests)===id)
   return list.length?[{id,label:groups[id].label,count:list.length,rows:list.map(a=>{
    const late=!a.done&&!!a.due&&a.due<model.today,now=!a.done&&a.due===model.today
    return {id:a.id,title:a.text,label:str('Workbench.Homework.HomeworkId',{id:a.id}),note:str('Workbench.Homework.Promise',{requester:a.requester,owner:a.owner??undecided,due:a.due?short(a.due):undecided}),
     ...(late?{due:str('Workbench.Homework.Late')}:now?{due:str('Workbench.Homework.Today')}:{}),tone:late?'Error' as const:'Warning' as const}
   })}]:[]
  })},
  selectedId:{type:'text',note:'選んだ宿題。まだ選んでいないときは、一覧の先頭',get:({arrival,fresh,chosenId,groups:list}:Scope)=>fresh&&arrival?arrival.item:chosenId??list[0]?.rows[0]?.id??''},
  aimed:{type:'number?',note:'別の画面から指された報告の番号',get:({arrival,selectedId}:Scope)=>arrival&&arrival.item===selectedId&&arrival.part?.startsWith('report:')?Number(arrival.part.slice(7)):undefined},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  action:{type:'Topics.Action?',get:({model,selectedId}:Scope)=>model.actions.find(x=>x.id===selectedId)},
  heading:{type:'str',get:({selectedId}:Scope)=>str('Workbench.Homework.HomeworkId',{id:selectedId})},
  retained:{type:'boolean',note:'条件から外れた宿題を、詳細に残しているか',get:({action,shown}:Scope)=>!!action&&!shown.includes(action)},
  pending:{type:'Topics.Request[]',note:'選んだ宿題への依頼。新しい宿題を書く間は、追加の依頼',get:({model,selectedId,form}:Scope)=>model.requests.filter(x=>x.target===(form?.mode==='Create'?'action':selectedId))},
  made:{type:'Topics.Request[]',note:'まだ番号のない、追加の依頼',get:({model,form}:Scope)=>form?.mode==='Create'?[]:model.requests.filter(x=>x.target==='action')},
  waiting:{type:'boolean',note:'結果が分からない依頼があり、同じ対象への操作を止めているか',get:({pending}:Scope)=>!!pending.length},
  unsure:{type:'boolean',note:'保存の結果が分からないか。二重に記録しないよう、確かめるまで保存できない',get:({waiting}:Scope)=>waiting},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined},
  stateLabel:{type:'str?',get:({action,model}:Scope)=>action&&groups[groupOf(action,model.requests)].label},
  stateTone:{type:'Badge.BadgeTone',get:({action,model}:Scope)=>action?groups[groupOf(action,model.requests)].tone:'Quiet'},
  owner:{type:'str',get:({action}:Scope)=>action?.owner??undecided},
  due:{type:'str',get:({action}:Scope)=>action?.due?short(action.due):undecided},
  condition:{type:'str',get:({action}:Scope)=>action?.condition??undecided},
  reports:{type:'Shown[]',note:'進捗報告。新しい順。確認は、報告ごとに示す',get:({action:a,model,pending}:Scope)=>(a?.reports??[]).map(r=>({id:r.id,no:r.no,name:str('Workbench.Homework.Report',{no:two(r.no)}),text:r.text,by:str('Workbench.Homework.Report.By',{when:r.when,by:r.by}),
   state:pending.length&&!r.ack?groups.Unknown.label:r.ack?str('Workbench.Homework.Report.Confirmed'):str('Workbench.Homework.Report.Waiting'),tone:r.ack&&!pending.length?'Success' as const:'Warning' as const,
   ...(r.ack?{ack:str('Workbench.Homework.Report.Ack',{when:r.ack.when,by:r.ack.by}),...(r.ack.note?{note:r.ack.note}:{})}:{}),
   confirmable:model.permitted.write&&!r.ack&&!a?.done&&!pending.length&&a?.requester===model.me}))},
  older:{type:'number',note:'最新より前の、まだ確認していない報告の数',get:({action}:Scope)=>(action?.reports??[]).slice(1).filter(r=>!r.ack).length},
  unconfirmed:{type:'number',get:({action}:Scope)=>(action?.reports??[]).filter(r=>!r.ack).length},
  reportable:{type:'boolean',note:'進捗を報告できるか。担当者だけが、完了する前に報告する',get:({action:a,model,pending}:Scope)=>!!a&&model.permitted.write&&!a.done&&!pending.length&&a.owner===model.me},
  finishable:{type:'boolean',note:'完了にできるか。依頼者だけが行う',get:({action:a,model,pending}:Scope)=>!!a&&model.permitted.write&&!a.done&&!pending.length&&a.requester===model.me},
  confirming:{type:'Glance?',note:'確認しようとしている報告',get:({action,form}:Scope)=>{const r=action?.reports.find(x=>x.no===form?.report);return r&&{head:str('Workbench.Homework.Confirm.Head',{no:two(r.no),when:r.when,by:r.by}),text:r.text}}},
  related:{type:'Related[]',get:({action:a,model}:Scope)=>{
   const topic=model.topics.find(x=>x.id===a?.topic),at=a?.source,meeting=model.meetings.find(x=>x.id===at?.meeting)
   return [...(topic?[{id:topic.id,title:topic.title,label:topic.id,to:{to:'topic' as const,item:topic.id,part:'homework'}}]:[]),
    ...(at&&meeting?[{id:meeting.id,title:meeting.title,label:str('Workbench.Homework.Agenda',{meeting:meeting.id,agenda:at.agenda}),to:{to:'meeting' as const,item:meeting.id,part:'agenda:'+at.agenda}}]:[])]
  }},
  met:{type:'Gathering[]',note:'この宿題を引き継いだ会議と、出所の会議。新しい順',get:({action:a,model}:Scope)=>model.meetings.filter(x=>x.id===a?.source?.meeting||x.carry.some(c=>c.action===a?.id)).sort((x,y)=>y.held.localeCompare(x.held)).map(x=>({id:x.id,title:x.title,note:x.held.replace('T',' '),to:{to:'meeting' as const,item:x.id,part:x.carry.some(c=>c.action===a?.id)?'carry':'agenda:'+(a?.source?.agenda??'')}}))},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  formTitle:{type:'str',get:({form}:Scope)=>form?.mode==='Report'?str('Workbench.Homework.Report.Add'):form?.mode==='Confirm'?str('Workbench.Homework.Confirm.Title'):str('Workbench.Homework.Create')},
  lacks:{type:'Lacks',note:'空のまま残っている、必須の欄',get:({checked,input:x,form}:Scope)=>({text:checked&&form?.mode!=='Confirm'&&!x.text.trim(),topic:checked&&form?.mode==='Create'&&!x.topic})},
  people:{type:'Choice[]',get:({model}:Scope)=>model.people.map(id=>({id,label:id}))},
  assignees:{type:'Choice[]',get:({people}:Scope)=>[{id:'',label:undecided},...people]},
  topicOptions:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Homework.ChooseTopic')},...model.topics.map(x=>({id:x.id,label:x.id+'　'+x.title}))]},
  sources:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Homework.Outside')},...model.meetings.filter(x=>!x.legacy).flatMap(x=>x.agenda.map(g=>({id:x.id+'/'+g.id,label:x.id+' 議題 '+g.id+'　'+g.title})))]},
  scopeOptions:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Shared.All')},{id:'owner',label:str('Workbench.Homework.Scope.Owner')},{id:'requester',label:str('Workbench.Homework.Scope.Requester')},...model.people.filter(x=>x!==model.me).map(x=>({id:'person:'+x,label:str('Workbench.Homework.Scope.Person',{name:x})}))]},
  stateOptions:{type:'Choice[]',get:():readonly Choice[]=>[{id:'open',label:str('Workbench.Homework.State.Open')},{id:'',label:str('Workbench.Shared.All')},...order.map(id=>({id,label:groups[id].label}))]},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({form,input:x,inputBase}:Scope)=>!!form&&!same(x,inputBase)}
 },
 events:{
  execute:{args:['Topics.Command'],returns:'Topics.Outcome',note:'報告・確認・完了・追加と、結果の照会の要求。答え方は、トピック（SCR-000026）と同じ'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['Topics.Reference'],note:'トピック・会議の、記録がある画面へ進む要求'},
  switchTo:{args:['text'],note:'トピックの一覧（topics）へ切り替える要求。元の画面へ戻る手がかりは変えない'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'選択中の宿題を添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  changeView:{args:['text'],note:'表示の切替。いま見せている表示を選び直したときは、何も頼まない',run:({switchTo}:Methods,id:string)=>{if(id!=='homework')switchTo(id)}},
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  choose:{args:['text'],note:'別の宿題を選ぶ。書きかけの入力があれば、先に確かめる',run:({selectedId,written,keep,setForm,ask}:Methods,id:string)=>{
   if(id!==selectedId&&written){ask('Discard',{next:id});return}
   if(id!==selectedId)setForm(undefined)
   keep(id,1)
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,groups:list,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedId,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=list.flatMap(g=>g.rows).findIndex(x=>x.id===selectedId);if(at<0||!children.Homework?.focus(at))children.Listing?.focus()})
  }},
  search:{args:['TermPart','text'],note:'条件を変える。選んでいる宿題は、条件から外れても替えない',run:({arrival,terms,setGiven,selectedId,chosenId,setChosenId}:Methods,part:'query'|'scope'|'state'|'order',value:string)=>{if(chosenId===undefined&&selectedId)setChosenId(selectedId);setGiven({...terms,turn:arrival?.turn??0,[part]:value})}},
  clearTerms:{run:({arrival,terms,setGiven}:Methods)=>setGiven({...empty,order:terms.order,turn:arrival?.turn??0})},
  leave:{args:['Topics.Reference','text'],note:'参照先へ移る前に、いまの選択と節を覚える',run:({selectedId,keep,setSpot,open}:Methods,to:Reference,section:string)=>{keep(selectedId,1);setSpot({id:selectedId,section,row:to.item??''});open(to)}},
  begin:{args:['Form','Input'],run:({setForm,setInput,setInputBase,setChecked,setFailure,setSent,setResult,afterUpdate,reveal,children}:Methods,form:Form,to:Input)=>{
   setForm(form);setInput(to);setInputBase(to);setChecked(false);setFailure(undefined);setSent(undefined);setResult(undefined)
   reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  openForm:{args:['FormMode'],run:({action,model,selectedId,keep,begin}:Methods,mode:'Report'|'Confirm'|'Create')=>{keep(selectedId,1);begin({mode,target:mode==='Create'?'':action?.id??''},{...blank,requester:model.me})}},
  openConfirm:{args:['number'],run:({selectedId,keep,begin}:Methods,report:number)=>{keep(selectedId,1);begin({mode:'Confirm',target:selectedId,report},blank)}},
  fill:{args:['InputPart','text'],run:({input:x,setInput}:Methods,part:keyof Input,value:string)=>setInput({...x,[part]:value})},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('Discard',{next:''});else close()}},
  close:{note:'入力の欄を閉じ、欄を開いた節へ戻る',run:({form,setForm,setSent,setFailure,afterUpdate,reveal,children}:Methods)=>{
   setForm(undefined);setSent(undefined);setFailure(undefined)
   const section=form?.mode==='Create'?'promise':'reports'
   reveal('Second');afterUpdate(()=>{if(children.HomeworkSections)children.HomeworkSections.visit(section);else (children.Detail??children.Listing)?.focus()})
  }},
  save:{run:({form:f,input:x,unsure,execute,keep,setChecked,setFailure,setSent,setResult,close,afterUpdate,reveal,children}:Methods)=>{
   if(!f||unsure)return
   setChecked(true)
   if(f.mode!=='Confirm'&&!x.text.trim()||f.mode==='Create'&&!x.topic)return
   const r=execute(f.mode==='Report'?{do:'report',action:f.target,text:x.text.trim()}:f.mode==='Confirm'?{do:'confirm',action:f.target,report:f.report??0,note:x.note.trim()}
    :{do:'addAction',topic:x.topic,text:x.text.trim(),requester:x.requester,...(x.assignee?{owner:x.assignee}:{}),...(x.due?{due:x.due}:{}),...(x.condition.trim()?{condition:x.condition.trim()}:{}),...(x.source?{source:sourceOf(x.source)}:{})})
   if(r.status!=='Done'){setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown'){reveal('Second');afterUpdate(()=>children.Editor?.focus())}return}
   const id=f.mode==='Create'?r.created??'':f.target
   if(f.mode==='Create')keep(id,1)
   setResult({target:id,text:r.text});close()
   reveal('Second');afterUpdate(()=>children.HomeworkSections?.visit(f.mode==='Create'?'promise':'reports'))
  }},
  askFinish:{run:({action,unconfirmed,ask}:Methods)=>{if(action)ask('FinishHomework',{id:action.id,text:action.text,unconfirmed})}},
  finish:{args:['text'],run:({execute,waiting,setResult,afterUpdate,reveal,children}:Methods,id:string)=>{if(waiting)return;const r=execute({do:'finish',action:id});if(r.status==='Done'){reveal('Second');afterUpdate(()=>(children.Detail??children.Listing)?.focus())}setResult({target:id,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text})}},
  detachView:{note:'入力と確認は渡さない',run:({selectedId,detach}:Methods)=>detach([...selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの欄から出した依頼だけで欄を閉じ、ほかの依頼は結果だけを示す',run:({model,execute,selectedId,sent,setSent,setFailure,setResult,close,afterUpdate,reveal,children}:Methods,id:string)=>{
   const made=model.requests.find(x=>x.id===id)?.target==='action',r=execute({do:'inquire',request:id})
   setResult({target:made&&id!==sent?'':selectedId,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text})
   if(r.status!=='Unknown'){reveal(made&&id!==sent?'First':'Second');afterUpdate(()=>(made&&id!==sent?children.Listing:children.Editor??children.Detail)?.focus())}
   if(id!==sent||r.status==='Unknown')return
   setSent(undefined)
   if(r.status==='Done')close();else setFailure(r.text)
  }},
  focus:{public:true,note:'内容へ焦点を移す。報告を指して開いたときと、参照先から戻ったときは、進んだ行へ移す',run:({fresh,aimed,spot,selectedId,related,met,narrow,step,children,sides}:Methods)=>{
   const section=fresh?aimed===undefined?undefined:'reports':spot?.id===selectedId?spot.section:undefined,
    row=fresh||!section?-1:(section==='meetings'?met:related).findIndex(x=>x.to.item===spot?.row)
   if(row>=0&&(section==='meetings'?children.Meetings:children.Related)?.focus(row))return
   if(section&&children.HomeworkSections)children.HomeworkSections.visit(section)
   else ((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()
  }}
 },
 guards:{LeaveGuard:{when:'written',ask:'LeaveWithInput'}},
 asking:{resets:['memoryId']},
 messages:{
  Discard:{key:'K003',note:'書きかけの入力を残したまま、欄を閉じるか、別の宿題を選ぶ前。next は選ぼうとした宿題',args:{next:'text'},events:asked,
   confirm:({setForm,keep,close}:Methods,{next}:Asked<'Discard'>)=>{if(next){setForm(undefined);keep(next,1)}else close()},
   priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K007',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.Homework.LeaveLoss'))},
  FinishHomework:{key:'K005',note:'宿題を完了にする前。まだ確認していない報告の件数を示す',args:{id:'text',text:'text',unconfirmed:'number'},events:asked,
   confirm:({finish}:Methods,{id}:Asked<'FinishHomework'>)=>finish(id),
   priority:'Normal',composition:confirm(str('Workbench.Homework.Message.Finish'),choose(equals('args.unconfirmed',0),str('Workbench.Homework.Message.FinishNote',{id:bind('args.id'),text:bind('args.text')}),str('Workbench.Homework.Message.FinishLeft',{id:bind('args.id'),text:bind('args.text'),count:bind('args.unconfirmed')})),str('Workbench.Homework.Finish'),'Primary')}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),panel:{name:'TopicView',value:'homework'}},slots:{
   title:[text('Title','HeadingLarge',str('Workbench.Function.Topics'),{lines:'Keep'})],
   views:[{part:'Views',of:'Tabs.Primary',props:{label:str('Workbench.Topics.Views'),options:[{id:'topics',label:str('Workbench.Topics.View.Topics')},{id:'homework',label:str('Workbench.Topics.View.Homework')}],value:'homework',onChange:event('changeView',raised()),panel:'TopicView'}}],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,editable,closed),button('Create',str('Workbench.Homework.Create'),event('openForm','Create'))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.Homework.List'),second:str('Workbench.Homework.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.Homework.Search'),keepClear:true,value:bind('terms.query'),onChange:event('search','query',raised()),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('model.actions.length')},children:[
    {part:'ByScope',of:'Select.Compact',props:{label:str('Workbench.Homework.Scope'),value:bind('terms.scope'),options:bind('scopeOptions'),onChange:event('search','scope',raised())}},
    {part:'ByState',of:'Select.Compact',props:{label:str('Workbench.Homework.State'),value:bind('terms.state'),options:bind('stateOptions'),onChange:event('search','state',raised())}},
    {part:'ByOrder',of:'Select.Compact',props:{label:str('Workbench.Homework.Order'),value:choose(equals('terms.order','new'),'new','due'),options:[{id:'due',label:str('Workbench.Homework.Order.Due')},{id:'new',label:str('Workbench.Homework.Order.New')}],onChange:event('search','order',raised())}}
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.Homework.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.Homework.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
function groupOf(a:Action,requests:readonly Readonly<{target:string}>[]):GroupId{return requests.some(x=>x.target===a.id)?'Unknown':a.done?'Done':!a.reports.length?'Doing':a.reports[0]!.ack?'Confirmed':'Reported'}
