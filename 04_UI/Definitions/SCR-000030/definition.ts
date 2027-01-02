import {all,any,bind,choose,concat,equals,event,nodes,not,present,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {RepositoryManagementMethods as Methods,RepositoryManagementScope as Scope,Repository,Shown} from '@ui/Workbench/screens/SCR-000030'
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
const identifier=(id:string,value:Value,variant='Primary'):Placed=>({part:id,of:'Identifier.'+variant,props:{value}})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>{
 const {error,description,...rest}=props
 return {part:id+'Field',of:'FormField.Primary',props:{label,required,...(error===undefined?{}:{error}),...(description===undefined?{}:{description})},children:[{part:id,of,props:{label,...(required?{required:true}:{}),...rest}}]}
}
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
const listNotice:Placed={...frame('ListNotices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[
 requests('Made','made','InquireMade'),
 when(present('told'),{...paragraph('ListNotice',bind('told')),props:{role:'Status'}})
]),when:any(present('told'),not(equals('made.length',0)))}
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const name=str('Workbench.Function.Repositories')
const rights:Readonly<Record<Repository['right'],Readonly<{label:Str;tone:'Success'|'Quiet'|'Warning'|'Error'}>>>={
 Write:{label:str('Workbench.RepositoryManagement.Right.Write'),tone:'Success'},
 Read:{label:str('Workbench.RepositoryManagement.Right.Read'),tone:'Quiet'},
 None:{label:str('Workbench.RepositoryManagement.Right.None'),tone:'Error'},
 Unknown:{label:str('Workbench.RepositoryManagement.Right.Unknown'),tone:'Warning'}
}
const links:Readonly<Record<Repository['link'],Str>>={
 Linked:str('Workbench.RepositoryManagement.Link.Linked'),
 Unlinked:str('Workbench.RepositoryManagement.Link.Unlinked'),
 Unknown:str('Workbench.RepositoryManagement.Link.Unknown')
}
const usable=(x:Repository)=>x.right==='Write'||x.right==='Read'
const ready=equals('model.status','Ready'),editable=bind('model.edit')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.RepositoryManagement.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 when(not(equals('shown.length',0)),{part:'Repositories',of:'List.Primary',props:{label:str('Workbench.RepositoryManagement.List')},children:[
  {part:'RepositoryItem',of:'ListItem.Primary',each:{of:bind('shown'),as:'x',key:bind('x.id')},props:{title:bind('x.name'),overline:bind('x.id'),supporting:bind('x.path'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{trailing:[
   {...badge('Using',str('Workbench.RepositoryManagement.Using'),'Accent','Outlined'),when:bind('x.using')},
   {...badge('RightShort',bind('x.rightLabel'),bind('x.rightTone')),when:bind('x.attention')}
  ]}}
 ]}),
 when(equals('shown.length',0),state('NoRepositories',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.RepositoryManagement.NoMatch'),str('Workbench.RepositoryManagement.None')),choose('filtered',undefined,str('Workbench.RepositoryManagement.NoneAdvice'))))
]}
const link=(id:string,label:Value,to:Value):Placed=>button(id,label,event('open',to))
const reading:Placed={...sections('RepositorySections',str('Workbench.RepositoryManagement.Sections'),bind('selectedId'),[
 {id:'registration',title:str('Workbench.RepositoryManagement.Section.Registration'),content:[
  pairs('RegistrationPairs',pair('RegisteredId',str('Workbench.RepositoryManagement.Id'),bind('repository.id')),pair('RegisteredName',str('Workbench.RepositoryManagement.Name'),bind('repository.name'))),
  pair('RegisteredPath',str('Workbench.RepositoryManagement.Path'),bind('repository.path')),
  pair('RegisteredOrigin',str('Workbench.RepositoryManagement.Origin'),choose(present('repository.origin'),bind('repository.origin'),str('Standard.State.Unset')))
 ]},
 {id:'usage',title:str('Workbench.RepositoryManagement.Section.Usage'),content:[
  pairs('UsagePairs',pair('UsageLink',str('Workbench.RepositoryManagement.Link'),bind('linkLabel')),pair('UsageRight',str('Workbench.RepositoryManagement.Right'),bind('rightLabel')),pair('UsageSpaces',str('Workbench.RepositoryManagement.Spaces'),str('Workbench.RepositoryManagement.SpaceCount',{direct:bind('direct'),isolation:bind('isolations')}))),
  when(equals('repository.right','Unknown'),secondary('RightAdvice',str('Workbench.RepositoryManagement.Right.Advice'))),
  when(equals('repository.right','None'),secondary('NoRight',str('Workbench.RepositoryManagement.Right.NoneAdvice'))),
  frame('UsageActs',row,[
   when(all(any(equals('repository.right','Unknown'),equals('repository.right','None')),not(present('pending'))),button('Check',str('Workbench.RepositoryManagement.Check'),event('check'))),
   when(all('usable',not('using'),present('repository.spaces')),button('Use',str('Workbench.RepositoryManagement.Use'),event('use',bind('repository.id')),undefined,'Primary')),
   link('ToSpaces',str('Workbench.RepositoryManagement.ToSpaces'),{to:'workspace',item:bind('repository.id')})
  ])
 ]},
 {id:'unregister',title:str('Workbench.RepositoryManagement.Section.Unregister'),content:[
  paragraph('UnregisterNote',str('Workbench.RepositoryManagement.Unregister.Note')),
  when(bind('using'),paragraph('UnregisterUsing',str('Workbench.RepositoryManagement.Unregister.Using'))),
  when(not(equals('running',0)),paragraph('UnregisterRunning',str('Workbench.RepositoryManagement.Unregister.Running',{count:bind('running')}))),
  when(not(editable),secondary('UnregisterDenied',str('Workbench.Shared.ReadOnly'))),
  {group:[
   field('UnregisterId',str('Workbench.RepositoryManagement.Unregister.Confirm',{id:bind('repository.id')}),'TextField.Primary',{value:bind('typed'),onChange:event('type')}),
   frame('UnregisterActs',row,[button('Unregister',str('Workbench.RepositoryManagement.Unregister'),event('unregister'),{disabled:not(equals('typed',bind('repository.id')))},'Danger')])
  ],when:all(editable,equals('running',0),not(present('pending')))}
 ]}
]),when:present('repository')}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.RepositoryManagement.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...frame('DetailNames',row,[identifier('DetailId',bind('repository.id'),'Copyable'),{...badge('DetailUsing',str('Workbench.RepositoryManagement.Using'),'Accent','Outlined'),when:bind('using')}]),when:present('repository')}
 ]),
 when(present('repository'),text('DetailTitle','HeadingSmall',bind('repository.name'),{role:'Heading2',tone:'Strong'})),
 unsettled(),outcome
])]},children:[
 reading,
 when(not(present('repository')),state('NoRepository',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.RepositoryManagement.Unselected'),str('Workbench.Shared.Missing',{id:bind('selectedId')})),choose(equals('selectedId',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
export default {
 id:'SCR-000030',
 name:'RepositoryManagement',
 types:{
  Detail:{key:'text',value:'text'},
  Status:['Ready','Loading','Failure','Denied'],
  SpaceKind:['Direct','Isolation'],
  // Removing は、削除が途中で止まった作業領域。
  SpaceState:['Ready','Removing'],
  // changes は未確定の変更、unsent は送っていないコミット、running は実行中のタスク、decisions は判断待ちの数。
  Space:{id:'text',name:'text',kind:'SpaceKind',branch:'text',head:'text',state:'SpaceState',changes:'number',unsent:'number',running:'number',decisions:'number'},
  Branch:{name:'text',head:'text'},
  LinkState:['Linked','Unlinked','Unknown'],
  Right:['Write','Read','None','Unknown'],
  Repository:{id:'text',name:'text',path:'text',origin:'text?',link:'LinkState',right:'Right',spaces:'Space[]',branches:'Branch[]'},
  // target は、登録なら register、作成なら create:登録ID、ほかは登録IDか「登録ID/作業領域ID」。
  // command は頼んだ内容で、結果が分かるまで、対象の値には反映しない。
  Request:{id:'text',target:'text',label:'text',command:'Command'},
  Current:{repository:'text',workspace:'text'},
  Model:{status:'Status',edit:'boolean',repositories:'Repository[]',requests:'Request[]'},
  // spaces・head・changes・unsent は、利用者が確かめた値。いまの値と違えば、置く側が断る。
  Command:[
   {do:['register'],id:'text',name:'text',path:'text'},{do:['check'],repository:'text'},{do:['unregister'],repository:'text',spaces:'number'},{do:['inquire'],request:'text'},
   {do:['createIsolation'],repository:'text',name:'text',branch:'text',commit:'text'},
   {do:['rename'],repository:'text',workspace:'text',name:'text',was:'text'},{do:['removeIsolation'],repository:'text',workspace:'text',head:'text',changes:'number',unsent:'number'}
  ],
  OutcomeStatus:['Done','Refused','Unknown'],
  // request は、Unknown のとき model.requests に加えた依頼の番号。
  Outcome:{status:'OutcomeStatus',text:'text',created:'text?',request:'text?'},
  // 場所を読み取った結果。読めなければ reason だけを返す。
  Inspection:{path:'text',origin:'text?',branch:'text?',head:'text?',reason:'text?'},
  ReferenceTo:['repository','workspace','work','change'],
  Reference:{to:'ReferenceTo',item:'text?',part:'text?'},
  Arrival:{turn:'number',item:'text',part:'text?'},
  Shown:{id:'text',name:'text',path:'text',using:'boolean',attention:'boolean',rightLabel:'str',rightTone:'Badge.BadgeTone'},
  Result:{target:'text',text:'str'}
 },
 properties:{
  model:{type:'Model',note:'作業先の記録。作業領域管理（SCR-000031）・登録・Isolation の追加・マージにも、同じ値を渡す。使用先は current で渡す'},
  current:{type:'Current?',note:'使用先。決まっていなければ省く'},
  arrival:{type:'Arrival?',note:'別の画面から渡された登録ID。turn が変わったときだけ選び直す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  query:{type:'text',state:true,default:'',remember:'memoryId'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだリポジトリ'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた番号'},
  typed:{type:'text',state:true,default:'',resets:['memoryId'],note:'登録解除の確認の入力'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  filtered:{type:'boolean',get:({query}:Scope)=>!!query.trim()},
  shown:{type:'Shown[]',get:({model,query,current}:Scope):readonly Shown[]=>{const q=query.trim().toLowerCase();return model.repositories.filter(x=>(x.id+' '+x.name+' '+x.path).toLowerCase().includes(q)).map(x=>({id:x.id,name:x.name,path:x.path,using:x.id===current?.repository,attention:!usable(x),rightLabel:rights[x.right].label,rightTone:rights[x.right].tone}))}},
  selectedId:{type:'text',note:'選んだリポジトリ。まだ選んでいないときは、使用中のもの、なければ一覧の先頭',get:({arrival,fresh,chosenId,model,current}:Scope)=>fresh&&arrival?arrival.item:chosenId??current?.repository??model.repositories[0]?.id??''},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  repository:{type:'Repository?',get:({model,selectedId}:Scope)=>model.repositories.find(x=>x.id===selectedId)},
  using:{type:'boolean',note:'選んだリポジトリが、使用中か',get:({repository,model,current}:Scope)=>!!repository&&repository.id===current?.repository},
  usable:{type:'boolean',get:({repository}:Scope)=>!!repository&&usable(repository)},
  linkLabel:{type:'str?',get:({repository}:Scope)=>repository&&links[repository.link]},
  rightLabel:{type:'str?',get:({repository}:Scope)=>repository&&rights[repository.right].label},
  direct:{type:'number',get:({repository}:Scope)=>(repository?.spaces??[]).filter(x=>x.kind==='Direct').length},
  isolations:{type:'number',get:({repository}:Scope)=>(repository?.spaces??[]).filter(x=>x.kind==='Isolation').length},
  running:{type:'number',note:'実行中のタスクの数。残っている間は解除できない',get:({repository}:Scope)=>(repository?.spaces??[]).reduce((n,x)=>n+x.running,0)},
  pending:{type:'Request[]',get:({model,selectedId}:Scope)=>model.requests.filter(x=>x.target===selectedId)},
  made:{type:'Request[]',note:'まだ対象のない、登録の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='register')},
  notice:{type:'str?',get:({result,selectedId}:Scope)=>result?.target===selectedId?result.text:undefined},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'登録・解除・権限の照合・作成・改名・削除と、結果の照会の要求。反映を確かめたら Done、断ったら Refused、結果が分からなければ Unknown を返し、model.requests に加える'},
  use:{args:['text'],note:'使用先をこのリポジトリへ替える要求。成立したら current を替える'},
  create:{note:'既存のリポジトリを登録する画面を開く要求'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['Reference'],note:'作業領域管理へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'選択中のリポジトリを添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  search:{args:['text'],note:'条件を変える。選んでいるリポジトリは、条件から外れても替えない',run:({setQuery,selectedId,chosenId,setChosenId}:Methods,value:string)=>{if(chosenId===undefined&&selectedId)setChosenId(selectedId);setQuery(value)}},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  choose:{args:['text'],run:({keep,setTyped}:Methods,id:string)=>{setTyped('');keep(id,1)}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,shown,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedId,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=shown.findIndex(x=>x.id===selectedId);if(at<0||!children.Repositories?.focus(at))children.Listing?.focus()})
  }},
  type:{args:['text'],run:({setTyped}:Methods,value:string)=>setTyped(value)},
  check:{run:({selectedId,pending,execute,setResult,afterUpdate,reveal,children}:Methods)=>{if(pending.length)return;const r=execute({do:'check',repository:selectedId});setResult({target:selectedId,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});reveal('Second');afterUpdate(()=>children.RepositorySections?.visit('usage'))}},
  unregister:{note:'登録だけを外す。外れたら、結果を一覧の側で示す',run:({repository,typed,pending,running,execute,setTyped,keep,setResult,afterUpdate,reveal,children}:Methods)=>{
   if(!repository||typed!==repository.id||pending.length||running)return
   const r=execute({do:'unregister',repository:repository.id,spaces:repository.spaces.length})
   setTyped('')
   if(r.status==='Done'){keep('',0);setResult({target:'',text:r.text});reveal('First');afterUpdate(()=>children.Listing?.focus())}
   else{setResult({target:repository.id,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する',run:({execute,made,selectedId,setResult,afterUpdate,reveal,children}:Methods,id:string)=>{const at=made.some(x=>x.id===id)?'':selectedId,r=execute({do:'inquire',request:id});setResult({target:at,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text});if(r.status!=='Unknown'){reveal(at?'Second':'First');afterUpdate(()=>(at?children.Detail:children.Listing)?.focus())}}},
  detachView:{note:'入力と確認は渡さない',run:({selectedId,detach}:Methods)=>detach([...selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh:again,selectedId,setResult}:Methods)=>{const ok=again();setResult({target:selectedId,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children,sides}:Methods)=>((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 composition:{part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
  title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
  actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,editable),button('Create',str('Workbench.RepositoryManagement.Create'),event('create'))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.RepositoryManagement.List'),second:str('Workbench.RepositoryManagement.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
  filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.RepositoryManagement.Search'),keepClear:true,value:bind('query'),onChange:event('search'),reset:choose('filtered',event('search','')),shown:bind('shown.length'),total:bind('model.repositories.length')}})],
  children:[
   {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.RepositoryManagement.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.RepositoryManagement.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
   unread(name)
  ]
 }}
} satisfies ScreenDefinition
