import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Command,ExternalTransferMethods as Methods,ExternalTransferScope as Scope} from '@ui/Workbench/screens/SCR-000050'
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
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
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
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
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
const name=str('Workbench.Function.Transfer'),ready=equals('model.status','Ready')
const stage=(path:string)=>choose(equals(path,'Draft'),str('Workbench.ExternalTransfer.Draft'),choose(equals(path,'Sent'),str('Workbench.ExternalTransfer.Sent'),choose(equals(path,'Unknown'),str('Workbench.ExternalTransfer.Unknown'),choose(equals(path,'Blocked'),str('Workbench.ExternalTransfer.Blocked'),str('Workbench.ExternalTransfer.Failed')))))
const tone=(path:string)=>choose(equals(path,'Draft'),'Neutral',choose(equals(path,'Sent'),'Success',choose(equals(path,'Unknown'),'Warning','Error')))
const wentName=choose(equals('transfer.state','Unknown'),str('Workbench.ExternalTransfer.Trying'),str('Workbench.ExternalTransfer.Went'))
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.ExternalTransfer.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listOf('Transfers',str('Workbench.ExternalTransfer.List'),'model.transfers',str('Workbench.ExternalTransfer.NoTransfers'),{title:bind('x.purpose'),overline:concat(bind('x.id'),'　',bind('x.at')),supporting:bind('x.to'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},[badge('TransferState',stage('x.state'),tone('x.state'))])
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.ExternalTransfer.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[{...badge('DetailState',stage('transfer.state'),tone('transfer.state')),when:present('transfer')}]),
 when(present('transfer'),text('DetailTitle','HeadingSmall',bind('transfer.purpose'),{role:'Heading2',tone:'Strong'})),
 unsettled()
])]},children:[{...sections('TransferSections',str('Workbench.ExternalTransfer.Sections'),bind('selectedId'),[
 {id:'to',title:str('Workbench.ExternalTransfer.Section.To'),content:[
  pairs('ToPairs',pair('To',str('Workbench.ExternalTransfer.To'),bind('transfer.to')),pair('Purpose',str('Workbench.ExternalTransfer.Purpose'),bind('transfer.purpose')),pair('By',str('Workbench.ExternalTransfer.By'),bind('transfer.by')),pair('Repository',str('Workbench.ExternalTransfer.Repository'),bind('transfer.repository.name')),pair('From',str('Workbench.ExternalTransfer.From'),bind('transfer.from'))),
  pairs('KeepPairs',pair('Kept',str('Workbench.ExternalTransfer.Kept'),bind('transfer.kept')),pair('Again',str('Workbench.ExternalTransfer.Again'),bind('transfer.again'))),
  secondary('NotPush',str('Workbench.ExternalTransfer.NotPush'))
 ]},
 {id:'range',title:str('Workbench.ExternalTransfer.Section.Range'),content:[
  checkList('Conditions',str('Workbench.ExternalTransfer.Conditions'),'conditions'),
  {group:[
   {part:'Items',of:'CheckboxGroup.Primary',props:{label:str('Workbench.ExternalTransfer.Items'),options:bind('choices'),value:bind('range'),onChange:event('chooseItems',raised()),error:choose(all('checked',equals('range.length',0)),str('Workbench.ExternalTransfer.Items.None'))}},
   when(not('sendable'),paragraph('NotSendable',str('Workbench.ExternalTransfer.NotSendable'))),
   frame('SendActs',row,[button('Send',str('Workbench.ExternalTransfer.Send'),event('askSend'),{disabled:any(not('sendable'),present('pending'))},'Primary')])
  ],when:equals('transfer.state','Draft')},
  {group:[
   strong('WentTitle',wentName),
   listOf('WentItems',wentName,'went',str('Workbench.ExternalTransfer.NoWent'),{title:bind('x.label'),overline:bind('x.version'),supporting:bind('x.kind')}),
   {group:[
    strong('StayedTitle',str('Workbench.ExternalTransfer.Stayed')),
    listOf('StayedItems',str('Workbench.ExternalTransfer.Stayed'),'stayed',str('Workbench.ExternalTransfer.NoItems'),{title:bind('x.label'),overline:bind('x.version'),supporting:choose('x.allowed',str('Workbench.ExternalTransfer.NotChosen'),bind('x.reason'))})
   ],when:not(equals('stayed.length',0))}
  ],when:not(equals('transfer.state','Draft'))}
 ]},
 {id:'result',title:str('Workbench.ExternalTransfer.Section.Result'),content:[
  pairs('ResultPairs',pair('ResultState',str('Workbench.ExternalTransfer.State'),stage('transfer.state')),{...pair('ResultAt',str('Workbench.ExternalTransfer.ResultAt'),bind('transfer.checkedAt')),when:present('transfer.checkedAt')},{...pair('Receipt',str('Workbench.ExternalTransfer.Receipt'),bind('transfer.receipt')),when:present('transfer.receipt')}),
  when(present('transfer.note'),paragraph('ResultNote',bind('transfer.note'))),
  when(equals('transfer.state','Unknown'),paragraph('UnknownNote',str('Workbench.ExternalTransfer.UnknownNote'))),
  when(all(present('transfer.link'),not('away')),frame('ResultActs',row,[button('OpenFrom',str('Workbench.ExternalTransfer.OpenFrom'),event('openFrom'))])),
  when(bind('away'),paragraph('Away',str('Workbench.ExternalTransfer.Away',{name:bind('transfer.repository.name')})))
 ]}
]),when:present('transfer')}]}
export default {
 id:'SCR-000050',
 name:'ExternalTransfer',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  State:['Draft','Sent','Unknown','Failed','Blocked'],
  // sent は、送ろうとした内容の番号。送る前と、送る前に止めたときは省く。
  // allowed が false の内容は選べない。reason に、秘密・許可の範囲外などの理由を入れる。秘密の値そのものは渡さない。
  Item:{id:'text',label:'text',version:'text',kind:'text',allowed:'boolean',reason:'text?'},
  Repository:{id:'text',name:'text'},
  Transfer:{id:'text',repository:'Repository',state:'State',purpose:'text',to:'text',by:'text',from:'text',at:'text',kept:'text',again:'text',conditions:'AdministratorHandover.Check[]',items:'Item[]',sent:'text[]?',checkedAt:'text?',receipt:'text?',note:'text?',link:'text?'},
  Request:{id:'text',label:'text',command:'Command'},
  Model:{status:'Status',revision:'text',transfers:'Transfer[]',requests:'Request[]'},
  Range:{transfer:'text',items:'text[]'},
  Choice:{id:'text',label:'text',description:'text',disabled:'boolean'},
  Command:[{do:['send'],transfer:'text',items:'text[]',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'},
  Result:{target:'text',text:'str'},
  Arrival:{turn:'number',item:'text'}
 },
 properties:{
  model:{type:'Model',note:'本人が扱える外部送信だけを渡す。秘密の値は渡さない'},
  arrival:{type:'Arrival?',note:'開く送信。渡すたびに turn を増やす'},
  current:{type:'text?',note:'使用中のリポジトリの id。作業先がなければ省く'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・位置を覚える名前'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  picked:{type:'Arrival?',state:true,remember:'memoryId',note:'選んだ送信と、選んだときに受け取っていた到着の番号'},
  step:{type:'number',state:true,initial:({arrival}:Pick<Scope,'arrival'>)=>arrival?1:0,remember:'memoryId',note:'狭い幅で見せる段。0 は一覧、1 は詳細'},
  chosen:{type:'Range?',state:true,resets:['memoryId'],note:'選び直した範囲と、その送信。別の送信には使わない。省くと、許可された内容のすべて'},
  checked:{type:'boolean',state:true,default:false,note:'選び残しを示すか'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  selectedId:{type:'text',get:({model,arrival,picked}:Scope)=>(arrival&&arrival.turn>(picked?.turn??0)?arrival.item:picked?.item)??model.transfers[0]?.id??''},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({arrival,picked,display}:Scope)=>arrival&&arrival.turn>(picked?.turn??0)&&display==='First'?'Both':display},
  transfer:{type:'Transfer?',get:({model,selectedId}:Scope)=>model.transfers.find(x=>x.id===selectedId)},
  away:{type:'boolean',note:'元の仕事が、使用中でないリポジトリにあるか。仕事は使用中のリポジトリの中だけで開くため、違う間は開く操作を出さない',get:({transfer,current}:Scope)=>!!transfer?.link&&transfer.repository.id!==current},
  conditions:{type:'AdministratorHandover.Check[]',get:({transfer}:Scope)=>transfer?.conditions??[]},
  range:{type:'text[]',note:'送る範囲。許可された内容だけ',get:({transfer,chosen}:Scope)=>(transfer?.items??[]).filter(x=>x.allowed&&(chosen?.transfer!==transfer?.id||chosen?.items.includes(x.id))).map(x=>x.id)},
  choices:{type:'Choice[]',get:({transfer}:Scope)=>(transfer?.items??[]).map(x=>({id:x.id,label:x.label+'　'+x.version,description:x.allowed?x.kind:x.reason??'',disabled:!x.allowed}))},
  sendable:{type:'boolean',note:'条件がすべて確かめられているか。確かめられないことと、条件が渡っていないことを、許可とみなさない',get:({conditions}:Scope)=>!!conditions.length&&conditions.every(x=>x.state==='Done')},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  pending:{type:'Request[]',note:'選んだ送信の、結果が分からない依頼',get:({model,selectedId}:Scope)=>model.requests.filter(x=>x.command.do==='send'&&x.command.transfer===selectedId)},
  went:{type:'Item[]',note:'送ったか、送ろうとした内容',get:({transfer}:Scope)=>(transfer?.items??[]).filter(x=>transfer?.sent?.includes(x.id))},
  stayed:{type:'Item[]',note:'送っていない内容',get:({transfer}:Scope)=>(transfer?.items??[]).filter(x=>!transfer?.sent?.includes(x.id))}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'外部への送信と、結果の照会の要求。渡す側は、本人・宛先・目的・範囲・許可を送る直前に確かめ直す。変わっていれば送らずに Refused と理由を返す。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  open:{args:['text'],note:'元の仕事を開く要求'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({arrival,selectedId,setPicked,setDisplay}:Methods,to:Methods['display'])=>{setPicked({turn:arrival?.turn??0,item:selectedId});setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  choose:{args:['text'],run:({arrival,selectedId,sides,setDisplay,setPicked,setStep,setChecked}:Methods,id:string)=>{if(id!==selectedId)setChecked(false);setDisplay(sides);setPicked({turn:arrival?.turn??0,item:id});setStep(1)}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({model,selectedId,arrival,setPicked,setStep,afterUpdate,children}:Methods,to:number)=>{
   setPicked({turn:arrival?.turn??0,item:selectedId});setStep(to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=model.transfers.findIndex(x=>x.id===selectedId);if(at<0||!children.Transfers?.focus(at))children.Listing?.focus()})
  }},
  chooseItems:{args:['text[]'],run:({selectedId,setChosen}:Methods,to:readonly string[])=>setChosen({transfer:selectedId,items:[...to]})},
  askSend:{run:({model,transfer,range,sendable,pending,setChecked,ask}:Methods)=>{
   setChecked(true)
   if(transfer&&transfer.state==='Draft'&&sendable&&range.length&&!pending.length)ask('ConfirmSend',{transfer:transfer.id,to:transfer.to,items:range,names:transfer.items.filter(x=>range.includes(x.id)).map(x=>x.label).join('、'),kept:transfer.kept,revision:model.revision})
  }},
  openFrom:{run:({transfer,away,open}:Methods)=>{if(transfer?.link&&!away)open(transfer.link)}},
  act:{args:['Command'],note:'確かめた内容で求める。結果が分からない依頼がある間は、もう一度求めない',run:({pending,execute,selectedId,setResult,afterUpdate,reveal,children}:Methods,command:Command)=>{
   if(pending.length)return
   const r=execute(command)
   setResult({target:selectedId,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。もう一度同じ依頼は出さない',run:({execute,selectedId,setResult,afterUpdate,reveal,children}:Methods,id:string)=>{
   const r=execute({do:'inquire',request:id})
   setResult({target:selectedId,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())
  }},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children,sides}:Methods)=>((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 asking:{resets:['memoryId']},
 messages:{
  ConfirmSend:{key:'K002',note:'外部へ送る前。示した範囲だけを送る',args:{transfer:'text',to:'text',items:'text[]',names:'text',kept:'text',revision:'text'},events:asked,
   confirm:({act}:Methods,{transfer,items,revision}:Asked<'ConfirmSend'>)=>act({do:'send',transfer,items,revision}),
   priority:'Normal',composition:confirm(
   str('Workbench.ExternalTransfer.Send.Title',{to:bind('args.to')}),str('Workbench.ExternalTransfer.Send.Loss',{names:bind('args.names'),kept:bind('args.kept')}),str('Workbench.ExternalTransfer.Send'),'Primary')}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,refresh,
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.ExternalTransfer.List'),second:str('Workbench.ExternalTransfer.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   children:[
    // 左右のどちらを隠しても、狭い幅でどちらの段にいても見えるように、結果は分けた領域の外に置く。
    {...frame('Notices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[outcome]),when:all(ready,present('notice'))},
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.ExternalTransfer.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.ExternalTransfer.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
