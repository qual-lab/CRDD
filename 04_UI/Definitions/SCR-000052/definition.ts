import {all,any,bind,choose,concat,equals,event,nodes,not,present,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Command,MigrationReviewMethods as Methods,MigrationReviewScope as Scope} from '@ui/Workbench/screens/SCR-000052'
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
const recordList=(id:string,label:Value,of:string):Placed=>listOf(id,label,of,str('Workbench.Shared.NoRecords'),{title:bind('x.text'),overline:bind('x.at'),supporting:bind('x.by')})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const name=str('Workbench.Function.Migration'),ready=equals('model.status','Ready')
const stage=(path:string)=>choose(equals(path,'Moved'),str('Workbench.MigrationReview.Moved'),choose(equals(path,'NotMoved'),str('Workbench.MigrationReview.NotMoved'),str('Workbench.MigrationReview.Unknown')))
const tone=(path:string)=>choose(equals(path,'Moved'),'Success',choose(equals(path,'NotMoved'),'Error','Warning'))
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.MigrationReview.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listOf('Items',str('Workbench.MigrationReview.List'),'shown',str('Workbench.MigrationReview.NoItems'),{title:bind('x.label'),overline:bind('x.kind'),supporting:bind('x.next'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},[badge('ItemState',stage('x.state'),tone('x.state'))])
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.MigrationReview.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[{...badge('DetailState',stage('item.state'),tone('item.state')),when:present('item')}]),
 when(present('item'),text('DetailTitle','HeadingSmall',bind('item.label'),{role:'Heading2',tone:'Strong'})),
 unsettled()
])]},children:[sections('MigrationSections',str('Workbench.MigrationReview.Sections'),bind('selectedId'),[
 {id:'where',title:str('Workbench.MigrationReview.Section.Where'),content:[
  pairs('WherePairs',pair('FromPlace',str('Workbench.MigrationReview.From'),bind('model.from')),pair('ToPlace',str('Workbench.MigrationReview.To'),bind('model.to')),pair('MovedAt',str('Workbench.MigrationReview.At'),bind('model.at')),pair('Owner',str('Workbench.MigrationReview.Owner'),bind('model.owner'))),
  pairs('ScopePairs',pair('ScopeText',str('Workbench.MigrationReview.Scope'),bind('model.scope')),pair('Reception',str('Workbench.MigrationReview.Reception'),bind('model.reception')))
 ]},
 {id:'item',title:str('Workbench.MigrationReview.Section.Item'),content:[
  when(not(present('item')),secondary('NoItem',str('Workbench.MigrationReview.NoItem'))),
  {group:[
   pairs('ItemPairs',pair('Before',str('Workbench.MigrationReview.Before'),bind('item.before')),pair('After',str('Workbench.MigrationReview.After'),bind('item.after')),pair('ItemOwner',str('Workbench.MigrationReview.Item.Owner'),bind('item.owner')),pair('ItemAt',str('Workbench.MigrationReview.Item.At'),bind('item.at'))),
   paragraph('ItemNext',bind('item.next')),
   when(equals('item.state','Unknown'),paragraph('ItemUnknown',str('Workbench.MigrationReview.Item.Unknown'))),
   when(not(equals('item.state','Moved')),frame('ItemActs',row,[button('Recheck',str('Workbench.MigrationReview.Recheck'),event('recheck'),{disabled:present('pending')})]))
  ],when:present('item')}
 ]},
 {id:'reopen',title:str('Workbench.MigrationReview.Section.Reopen'),content:[
  checkList('Reopen',str('Workbench.MigrationReview.Reopen'),'model.reopen'),
  when(not(equals('left',0)),paragraph('LeftNote',str('Workbench.MigrationReview.Left',{count:bind('left')}))),
  paragraph('OldNote',str('Workbench.MigrationReview.Old')),
  recordList('MigrationRecords',str('Workbench.MigrationReview.Records'),'model.records')
 ]}
])]}
export default {
 id:'SCR-000052',
 name:'MigrationReview',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  State:['Moved','NotMoved','Unknown'],
  // next は、次に誰が何を確かめるか。
  Item:{id:'text',kind:'text',label:'text',before:'text',after:'text',state:'State',owner:'text',at:'text',next:'text'},
  Request:{id:'text',label:'text',command:'Command'},
  Model:{status:'Status',revision:'text',from:'text',to:'text',at:'text',owner:'text',scope:'text',reception:'text',items:'Item[]',reopen:'AdministratorHandover.Check[]',records:'UserManagement.Record[]',requests:'Request[]'},
  Command:[{do:['recheck'],item:'text',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text'},
  Result:{target:'text',text:'str'},
  Filter:['All','Moved','NotMoved','Unknown']
 },
 properties:{
  model:{type:'Model',note:'移行の照合。管理者にだけ渡す。資格の値そのものは渡さない'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・位置を覚える名前'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  filter:{type:'Filter',state:true,default:'All',remember:'memoryId',note:'一覧に出す状態'},
  chosen:{type:'text?',state:true,remember:'memoryId',note:'選んだ項目'},
  step:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で見せる段。0 は一覧、1 は詳細'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  shown:{type:'Item[]',get:({model,filter}:Scope)=>model.items.filter(x=>filter==='All'||x.state===filter)},
  selectedId:{type:'text',note:'選んだ項目。絞り込みから外れても替えない',get:({model,chosen}:Scope)=>chosen??model.items[0]?.id??''},
  item:{type:'Item?',get:({model,selectedId}:Scope)=>model.items.find(x=>x.id===selectedId)},
  left:{type:'number',note:'移行済みと確かめられていない件数',get:({model}:Scope)=>model.items.filter(x=>x.state!=='Moved').length},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'項目の照合と、結果の照会の要求。照合は読むだけで、登録も受付もやり直さない。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({setDisplay}:Methods,to:Methods['display'])=>setDisplay(to)},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,display,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&display!=='Both'&&display!==side)setDisplay('Both')}},
  sift:{args:['text'],run:({setFilter}:Methods,to:string)=>setFilter(to==='Moved'||to==='NotMoved'||to==='Unknown'?to:'All')},
  choose:{args:['text'],run:({setChosen,setStep}:Methods,id:string)=>{setChosen(id);setStep(1)}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({shown,selectedId,setStep,afterUpdate,children}:Methods,to:number)=>{
   setStep(to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=shown.findIndex(x=>x.id===selectedId);if(at<0||!children.Items?.focus(at))children.Listing?.focus()})
  }},
  recheck:{run:({model,item,act}:Methods)=>{if(item)act({do:'recheck',item:item.id,revision:model.revision})}},
  act:{args:['Command'],note:'確かめた内容で求める。結果が分からない依頼がある間は、もう一度求めない',run:({pending,execute,selectedId,setResult,afterUpdate,reveal,children}:Methods,command:Command)=>{
   if(pending.length)return
   const r=execute(command)
   setResult({target:command.do==='recheck'?command.item:selectedId,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。もう一度同じ依頼は出さない。結果は、頼んだ項目を選んで示す',run:({pending,execute,selectedId,setChosen,setStep,setResult,afterUpdate,reveal,children}:Methods,id:string)=>{
   const command=pending.find(x=>x.id===id)?.command,target=command?.do==='recheck'?command.item:selectedId,r=execute({do:'inquire',request:id})
   setChosen(target);setStep(1)
   setResult({target,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())
  }},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children,display}:Methods)=>((narrow?!step:display==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 composition:{part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
  title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
  actions:[frame('Tools',{...row,Gap:'L3'},[back,refresh,
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.MigrationReview.List'),second:str('Workbench.MigrationReview.Detail'),value:bind('display'),onChange:event('show')}})
   ])],
  filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'SegmentedControl.Primary',props:{label:str('Workbench.MigrationReview.Filter'),options:[{id:'All',label:str('Workbench.Shared.All')},{id:'NotMoved',label:str('Workbench.MigrationReview.NotMoved')},{id:'Unknown',label:str('Workbench.MigrationReview.Unknown')},{id:'Moved',label:str('Workbench.MigrationReview.Moved')}],value:bind('filter'),onChange:event('sift')}})],
  children:[
   // 左右のどちらを隠しても、狭い幅でどちらの段にいても見えるように、結果は分けた領域の外に置く。
   {...frame('Notices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[outcome]),when:all(ready,present('notice'))},
   {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.MigrationReview.List'),min:30,visibility:choose(all(not('narrow'),equals('display','Second')),'Collapsed','Visible')},
     {name:str('Workbench.MigrationReview.Detail'),min:30,visibility:choose(all(not('narrow'),equals('display','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
   unread(name)
  ]
 }}
} satisfies ScreenDefinition
