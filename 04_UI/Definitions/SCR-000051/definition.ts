import {all,bind,choose,equals,event,nodes,not,present,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {ServiceAvailabilityMethods as Methods,ServiceAvailabilityScope as Scope} from '@ui/Workbench/screens/SCR-000051'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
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
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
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
const service=(path:string)=>choose(equals(path,'Available'),str('Workbench.ServiceAvailability.Available'),choose(equals(path,'Limited'),str('Workbench.ServiceAvailability.Limited'),choose(equals(path,'Stopped'),str('Workbench.ServiceAvailability.Stopped'),str('Workbench.ServiceAvailability.Unknown'))))
const work=(path:string)=>choose(equals(path,'CanContinue'),str('Workbench.ServiceAvailability.CanContinue'),choose(equals(path,'Waiting'),str('Workbench.ServiceAvailability.Waiting'),choose(equals(path,'Affected'),str('Workbench.ServiceAvailability.Affected'),str('Workbench.ServiceAvailability.Work.Unknown'))))
const plan=(path:string)=>choose(equals(path,'Planned'),str('Workbench.ServiceAvailability.Planned'),choose(equals(path,'Active'),str('Workbench.ServiceAvailability.Active'),str('Workbench.ServiceAvailability.Ended')))
const body=stepped(str('Workbench.Function.Service'),str('Workbench.ServiceAvailability.Sections'),[
 {id:'services',title:str('Workbench.ServiceAvailability.Section.Services'),content:[
  listOf('Services',str('Workbench.ServiceAvailability.Services'),'range.services',str('Workbench.ServiceAvailability.NoServices'),{title:bind('x.label'),overline:bind('x.at'),supporting:bind('x.detail')},[badge('ServiceState',service('x.state'),choose(equals('x.state','Available'),'Success',choose(equals('x.state','Stopped'),'Error','Warning')))]),
  strong('WorksTitle',choose(equals('view','mine'),str('Workbench.ServiceAvailability.MyWorks'),str('Workbench.ServiceAvailability.Works'))),
  secondary('WorksNote',str('Workbench.ServiceAvailability.Works.Note')),
  {...listOf('Works',str('Workbench.ServiceAvailability.Works.List'),'range.works',str('Workbench.ServiceAvailability.NoWorks'),{title:bind('x.label'),overline:nodes(text('WorkId','BodyMedium',bind('x.id'),{tone:'Muted'})),supporting:bind('x.detail')},[badge('WorkState',work('x.state'),choose(equals('x.state','CanContinue'),'Success',choose(equals('x.state','Affected'),'Error','Warning')))])}
 ]},
 {id:'stops',title:str('Workbench.ServiceAvailability.Section.Stops'),content:[
  when(equals('range.stops.length',0),paragraph('NoStops',str('Workbench.ServiceAvailability.NoStops'))),
  {part:'StopCard',of:'Container.Card',each:{of:bind('range.stops'),as:'s',key:bind('s.id')},children:[frame('StopBody',stack,[
   frame('StopHead',row,[strong('StopName',bind('s.label')),badge('StopState',plan('s.state'),choose(equals('s.state','Ended'),'Quiet','Warning'))]),
   pairs('StopPairs',pair('StopAt',str('Workbench.ServiceAvailability.Stop.At'),bind('s.at')),pair('StopBy',str('Workbench.ServiceAvailability.Stop.By'),bind('s.by'))),
   pair('StopReception',str('Workbench.ServiceAvailability.Stop.Reception'),bind('s.reception')),
   pair('StopImpact',str('Workbench.ServiceAvailability.Stop.Impact'),bind('s.impact')),
   pair('StopResume',str('Workbench.ServiceAvailability.Stop.Resume'),bind('s.resume'))
  ])]},
  secondary('StopNote',str('Workbench.ServiceAvailability.Stop.Note'))
 ]},
 {id:'elsewhere',title:str('Workbench.ServiceAvailability.Section.Elsewhere'),content:[
  paragraph('ElsewhereNote',str('Workbench.ServiceAvailability.Elsewhere')),
  listOf('Contacts',str('Workbench.ServiceAvailability.Contacts'),'model.contacts',str('Workbench.ServiceAvailability.NoContacts'),{title:bind('x.label'),supporting:bind('x.detail')})
 ]}
],[
 pairs('Observed',pair('ObservedAt',str('Workbench.ServiceAvailability.Observed'),bind('range.observed')),pair('ObservedIn',str('Workbench.ServiceAvailability.Environment'),bind('model.environment'))),
 when(bind('range.old'),paragraph('OldNote',str('Workbench.ServiceAvailability.Old'))),
 outcome
],[back],{panel:{name:'ServiceView',value:bind('view')},list:[{part:'Views',of:'Tabs.Primary',when:all(equals('model.status','Ready'),present('model.managed')),props:{label:str('Workbench.ServiceAvailability.View.Label'),options:[{id:'mine',label:str('Workbench.ServiceAvailability.MyWorks')},{id:'managed',label:str('Workbench.ServiceAvailability.View.Managed')}],value:bind('view'),onChange:event('changeView'),panel:'ServiceView'}}]})
export default {
 id:'SCR-000051',
 name:'ServiceAvailability',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  ServiceState:['Available','Limited','Stopped','Unknown'],
  Service:{id:'text',label:'text',state:'ServiceState',at:'text',detail:'text'},
  WorkState:['CanContinue','Waiting','Affected','Unknown'],
  Work:{id:'text',label:'text',state:'WorkState',detail:'text'},
  StopState:['Planned','Active','Ended'],
  Stop:{id:'text',label:'text',state:'StopState',at:'text',by:'text',reception:'text',impact:'text',resume:'text'},
  Range:{observed:'text',old:'boolean',services:'Service[]',works:'Work[]',stops:'Stop[]'},
  Contact:{id:'text',label:'text',detail:'text'},
  // managed は、管理の資格を確かめた本人にだけ渡す。省くと、管理範囲の切替を出さない。
  Model:{status:'Status',environment:'text',mine:'Range',managed:'Range?',contacts:'Contact[]'},
  View:['mine','managed']
 },
 properties:{
  model:{type:'Model',note:'利用可否と停止の影響。本人の範囲と、管理できる人にだけ渡す管理範囲を分ける'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'位置を覚える名前'},
  wanted:{type:'View',state:true,default:'mine',remember:'memoryId',note:'選んだ範囲'},
  notice:{type:'str?',state:true,note:'取り直した結果'},
  view:{type:'View',note:'示す範囲。管理範囲が渡されなくなったら、自分の仕事に戻す',get:({model,wanted}:Scope)=>wanted==='managed'&&model.managed?'managed':'mine'},
  range:{type:'Range',get:({model,view}:Scope)=>view==='managed'&&model.managed?model.managed:model.mine}
 },
 events:{
  refresh:{returns:'boolean',note:'最新の状態を取り直す要求。取り直せたら true。仕事は始めない'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  changeView:{args:['text'],run:({setWanted,setNotice}:Methods,to:string)=>{setNotice(undefined);setWanted(to==='managed'?'managed':'mine')}},
  update:{run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({children}:Methods)=>children.Body?.focus()}
 },
 composition:body
} satisfies ScreenDefinition
