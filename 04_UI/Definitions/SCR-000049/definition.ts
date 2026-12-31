import {bind,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,DataAndAiUseMethods as Methods,DataAndAiUseScope as Scope,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000049'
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
const widen:Placed=when(not('narrow'),iconButton('Widen',choose(equals('display','detail'),'split','maximize'),choose(equals('display','detail'),str('Workbench.Shared.ShowBoth'),str('Workbench.Shared.Widen')),event('show',choose(equals('display','detail'),'both','detail'))))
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
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),muted(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
  button(inquire,str('Workbench.Shared.Inquire'),event('inquire',bind('q.id')))
 ])]},...more
],{role:'Status'}),when:not(equals(of+'.length',0))})
const unsettled=(more:readonly Placed[]=[]):Placed=>requests('Pending','pending','Inquire',more)
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const checkLabel=(path:string)=>choose(equals(path,'Done'),str('Workbench.Shared.CheckDone'),choose(equals(path,'Waiting'),str('Workbench.Shared.CheckWaiting'),choose(equals(path,'Unknown'),str('Workbench.Shared.CheckUnknown'),str('Workbench.Shared.CheckBlocked'))))
const checkTone=(path:string)=>choose(equals(path,'Done'),'Success',choose(equals(path,'Blocked'),'Error','Warning'))
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
let issued=0
/** 要求ごとの番号。同じ内容の確認を続けて出しても、別の要求として扱う。 */
const newId=()=>'d'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const name=str('Workbench.Function.Personal'),ready=equals('model.status','Ready')
const permission=(path:string)=>choose(equals(path,'Allowed'),str('Workbench.DataAndAiUse.Allowed'),choose(equals(path,'Stopped'),str('Workbench.DataAndAiUse.Stopped'),str('Workbench.DataAndAiUse.Fixed')))
const permissionTone=(path:string)=>choose(equals(path,'Allowed'),'Success',choose(equals(path,'Stopped'),'Muted','Neutral'))
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.DataAndAiUse.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listOf('Uses',str('Workbench.DataAndAiUse.List'),'model.uses',str('Workbench.DataAndAiUse.NoUses'),{title:bind('x.label'),supporting:bind('x.data'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},[badge('UseState',permission('x.permission'),permissionTone('x.permission'))])
]}
const editor:Placed={...frame('Ask',stack,[
 strong('AskTitle',str('Workbench.DataAndAiUse.Ask.Title')),
 muted('AskNote',str('Workbench.DataAndAiUse.Ask.Note')),
 {part:'AskKind',of:'RadioGroup.Primary',props:{label:str('Workbench.DataAndAiUse.Ask.Kind'),options:[{id:'Correct',label:str('Workbench.DataAndAiUse.Correct')},{id:'Delete',label:str('Workbench.DataAndAiUse.Delete')}],value:bind('kind'),onChange:event('chooseKind')}},
 field('AskText',str('Workbench.DataAndAiUse.Ask.Text'),'TextArea.Primary',{value:bind('body'),rows:4,onChange:event('write'),disabled:present('pending'),invalid:bind('lacks'),error:choose('lacks',str('Workbench.Shared.Required',{name:str('Workbench.DataAndAiUse.Ask.Text')}))},true),
 frame('AskActs',{...row,Justify:'End'},[button('CancelAsk',str('Standard.Action.Cancel'),event('askClose')),button('SendAsk',str('Workbench.DataAndAiUse.Ask.Send'),event('send'),{disabled:present('pending')},'Primary')])
]),when:bind('asking')}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.DataAndAiUse.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[{...badge('DetailState',permission('use.permission'),permissionTone('use.permission')),when:present('use')},widen]),
 when(present('use'),text('DetailTitle','HeadingSmall',bind('use.label'),{role:'Heading2'})),
 unsettled(),outcome
])]},children:[{...sections('UseSections',str('Workbench.DataAndAiUse.Sections'),bind('selectedId'),[
 {id:'now',title:str('Workbench.DataAndAiUse.Section.Now'),content:[
  pairs('NowPairs',pair('Data',str('Workbench.DataAndAiUse.Data'),bind('use.data')),pair('To',str('Workbench.DataAndAiUse.To'),bind('use.to')),pair('Seen',str('Workbench.DataAndAiUse.Seen'),bind('use.seen')),pair('Kept',str('Workbench.DataAndAiUse.Kept'),bind('use.kept')),pair('NowAt',str('Workbench.DataAndAiUse.At'),bind('use.at'))),
  strong('SureTitle',str('Workbench.DataAndAiUse.Sure')),paragraph('Sure',bind('use.sure')),
  strong('LimitTitle',str('Workbench.DataAndAiUse.Limit')),paragraph('Limit',bind('use.limit')),
  {group:[strong('PlanTitle',str('Workbench.DataAndAiUse.Plan')),paragraph('Plan',bind('use.plan'))],when:present('use.plan')}
 ]},
 {id:'allow',title:str('Workbench.DataAndAiUse.Section.Allow'),content:[
  paragraph('AllowNote',str('Workbench.DataAndAiUse.Allow.Note')),
  pairs('AllowPairs',pair('Continues',str('Workbench.DataAndAiUse.Continues'),bind('use.continues')),pair('Passed',str('Workbench.DataAndAiUse.Passed'),bind('use.passed'))),
  when(equals('use.permission','Fixed'),muted('AllowFixed',str('Workbench.DataAndAiUse.Allow.Fixed'))),
  when(not(equals('use.permission','Fixed')),frame('AllowActs',row,[button('Change',choose(equals('use.permission','Allowed'),str('Workbench.DataAndAiUse.Stop'),str('Workbench.DataAndAiUse.Allow')),event('askChange'),{disabled:present('pending')})]))
 ]},
 {id:'ask',title:str('Workbench.DataAndAiUse.Section.Ask'),content:[
  when(not('asking'),frame('BeginActs',row,[button('BeginAsk',str('Workbench.DataAndAiUse.Ask.Title'),event('begin'),{disabled:present('pending')})])),
  editor
 ]},
 {id:'receipts',title:str('Workbench.DataAndAiUse.Section.Receipts'),content:[
  listOf('Receipts',str('Workbench.DataAndAiUse.Receipts'),'own',str('Workbench.DataAndAiUse.NoReceipts'),{title:bind('x.text'),overline:concat(bind('x.id'),'　',bind('x.at')),supporting:bind('x.left')},[badge('ReceiptState',checkLabel('x.state'),checkTone('x.state'))]),
  frame('ReceiptActs',row,[button('ToTransfers',str('Workbench.DataAndAiUse.ToTransfers'),event('openTransfers'))])
 ]}
]),when:present('use')}]}
export default {
 id:'SCR-000049',
 name:'DataAndAiUse',
 types:{
  LeavePurpose:['Move','SignOut'],
  Status:['Ready','Loading','Failure','Denied'],
  Permission:['Allowed','Stopped','Fixed'],
  // sure はいま保証していること、limit は保証していないこと、plan はまだ有効でない予定。passed はすでに渡した情報。
  Use:{id:'text',label:'text',data:'text',to:'text',seen:'text',kept:'text',at:'text',sure:'text',limit:'text',plan:'text?',continues:'text',passed:'text',permission:'Permission'},
  // left は、まだ反映していないか、確かめられない範囲。
  Receipt:{id:'text',use:'text',at:'text',text:'text',state:'AdministratorHandover.CheckState',left:'text?'},
  Request:{id:'text',label:'text',command:'Command'},
  Model:{status:'Status',revision:'text',person:'text',uses:'Use[]',receipts:'Receipt[]',requests:'Request[]'},
  Kind:['Correct','Delete'],
  Command:[{do:['change'],use:'text',allow:'boolean',revision:'text'},{do:['ask'],use:'text',kind:'Kind',body:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'},
  Display:['both','detail']
 },
 properties:{
  model:{type:'Model',note:'本人の情報の使われ方。本人にだけ渡し、ほかの利用者の情報は渡さない'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・位置を覚える名前'},
  display:{type:'Display',state:true,default:'both',remember:'memoryId'},
  chosen:{type:'text?',state:true,remember:'memoryId',note:'選んだ利用目的'},
  step:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で見せる段。0 は一覧、1 は詳細'},
  asking:{type:'boolean',state:true,default:false,resets:['memoryId'],note:'訂正・削除の入力を開いているか'},
  kind:{type:'Kind',state:true,default:'Correct',resets:['memoryId']},
  body:{type:'text',state:true,default:'',resets:['memoryId'],note:'依頼の内容'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  request:{type:'Message?',state:true,resets:['memoryId']},
  selectedId:{type:'text',get:({model,chosen}:Scope)=>chosen??model.uses[0]?.id??''},
  use:{type:'Use?',get:({model,selectedId}:Scope)=>model.uses.find(x=>x.id===selectedId)},
  own:{type:'Receipt[]',note:'選んだ利用目的の控え',get:({model,selectedId}:Scope)=>model.receipts.filter(x=>x.use===selectedId)},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  lacks:{type:'boolean',note:'必須の内容がないことを示すか。空白だけの入力も、ないものとする',get:({checked,body}:Scope)=>checked&&!body.trim()},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({asking,body}:Scope)=>asking&&!!body}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'許可の変更・撤回と、訂正・削除の依頼、結果の照会の要求。撤回した範囲は、反映の確認を待たずに利用を止める。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  openTransfers:{note:'外部へ送った結果の画面へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい'}
 },
 methods:{
  show:{args:['Display'],run:({setDisplay}:Methods,to:'both'|'detail')=>setDisplay(to)},
  select:{args:['text'],run:({setChosen,setStep,setNotice,clear}:Methods,id:string)=>{clear();setNotice(undefined);setChosen(id);setStep(1)}},
  choose:{args:['text'],run:({selectedId,written,setStep,select,setRequest}:Methods,id:string)=>{if(id===selectedId)setStep(1);else if(written)setRequest({id:newId(),kind:'Workbench.DataAndAiUse.Discard',args:{next:id}});else select(id)}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({model,selectedId,setStep,afterUpdate,children}:Methods,to:number)=>{
   setStep(to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=model.uses.findIndex(x=>x.id===selectedId);if(at<0||!children.Uses?.focus(at))children.Listing?.focus()})
  }},
  begin:{note:'入力の欄を開き、入力の欄へ焦点を移す',run:({clear,setAsking,afterUpdate,children}:Methods)=>{clear();setAsking(true);afterUpdate(()=>children.Ask?.focus())}},
  chooseKind:{args:['text'],run:({setKind}:Methods,id:string)=>setKind(id==='Delete'?'Delete':'Correct')},
  write:{args:['text'],run:({setBody}:Methods,value:string)=>setBody(value)},
  clear:{run:({setAsking,setKind,setBody,setChecked}:Methods)=>{setAsking(false);setKind('Correct');setBody('');setChecked(false)}},
  askClose:{note:'入力の欄を閉じ、開いた操作のある詳細へ焦点を戻す',run:({written,clear,setRequest,afterUpdate,children}:Methods)=>{if(written){setRequest({id:newId(),kind:'Workbench.DataAndAiUse.Discard',args:{next:''}});return}clear();afterUpdate(()=>children.Detail?.focus())}},
  send:{run:({model,use,kind,body,setChecked,act}:Methods)=>{setChecked(true);if(use&&body.trim())act({do:'ask',use:use.id,kind,body:body.trim(),revision:model.revision})}},
  askChange:{run:({model,use,pending,setRequest}:Methods)=>{if(use&&!pending.length&&use.permission!=='Fixed')setRequest({id:newId(),kind:'Workbench.DataAndAiUse.ConfirmChange',args:{use:use.id,name:use.label,allow:use.permission!=='Allowed',continues:use.continues,passed:use.passed,revision:model.revision}})}},
  act:{args:['Command'],note:'確かめた内容で求める。結果が分からない依頼がある間は、もう一度求めない。成立したときだけ、入力を空にする',run:({pending,execute,setNotice,clear,afterUpdate,children}:Methods,command:Command)=>{
   if(pending.length)return
   const r=execute(command)
   if(r.status==='Done'&&command.do==='ask')clear()
   setNotice(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);afterUpdate(()=>children.Detail?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。もう一度同じ依頼は出さない',run:({pending,execute,setNotice,clear,afterUpdate,children}:Methods,id:string)=>{
   const asked=pending.find(x=>x.id===id)?.command.do==='ask',r=execute({do:'inquire',request:id})
   if(r.status==='Done'&&asked)clear()
   setNotice(r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text);afterUpdate(()=>children.Detail?.focus())
  }},
  update:{note:'取り直す。書きかけの入力は残す',run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children}:Methods)=>(narrow&&!step?children.Listing:children.Detail??children.Listing)?.focus()},
  unsaved:{public:true,returns:'boolean',note:'書きかけの入力があるか',run:({written}:Methods)=>written},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.DataAndAiUse.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,clear,select,act,afterUpdate,children}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   const yes=to.answer==='confirm'
   if(request.kind==='Workbench.DataAndAiUse.LeaveWithInput'){decideLeave(request.args.turn,yes);return}
   if(!yes)return
   if(request.kind==='Workbench.DataAndAiUse.Discard'){if(request.args.next)select(request.args.next);else{clear();afterUpdate(()=>children.Detail?.focus())}return}
   act({do:'change',use:request.args.use,allow:request.args.allow,revision:request.args.revision})
  }}
 },
 messages:{
  ConfirmChange:{key:'K003',note:'許可を出すか、取り消す前',args:{use:'text',name:'text',allow:'boolean',continues:'text',passed:'text',revision:'text'},events:asked,priority:'Normal',composition:confirm(
   choose('args.allow',str('Workbench.DataAndAiUse.Allow.Title',{name:bind('args.name')}),str('Workbench.DataAndAiUse.Stop.Title',{name:bind('args.name')})),
   choose('args.allow',str('Workbench.DataAndAiUse.Allow.Loss'),str('Workbench.DataAndAiUse.Stop.Loss',{continues:bind('args.continues'),passed:bind('args.passed')})),
   choose('args.allow',str('Workbench.DataAndAiUse.Allow'),str('Workbench.DataAndAiUse.Stop')),'Primary')},
  Discard:{key:'K002',note:'書きかけの依頼を残したまま、閉じるか、別の利用目的を選ぶ前。next は選ぼうとした先',args:{next:'text'},events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K004',note:'書きかけの依頼を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.DataAndAiUse.LeaveLoss'))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,refresh])],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.DataAndAiUse.List'),min:30,visibility:choose('narrow','Visible',choose(equals('display','detail'),'Collapsed','Visible'))},{name:str('Workbench.DataAndAiUse.Detail'),min:30}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
