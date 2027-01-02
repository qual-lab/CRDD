import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Place,Shown,WorkspaceManagementMethods as Methods,WorkspaceManagementScope as Scope} from '@ui/Workbench/screens/SCR-000031'
import type {Model} from '@ui/Workbench/screens/SCR-000030'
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
const name=str('Workbench.Function.Workspaces')
const keyOf=(repository:string,workspace:string)=>repository+'/'+workspace
/** すべてのリポジトリの作業領域。作業領域の ID はリポジトリをまたいで重なるため、登録IDと組にする。 */
const placesOf=(model:Model):readonly Place[]=>model.repositories.flatMap(r=>r.spaces.map(s=>({...s,key:keyOf(r.id,s.id),repository:r.id,repositoryName:r.name})))
const currentOf=(at:Scope['current'])=>at&&keyOf(at.repository,at.workspace)
const ready=equals('model.status','Ready'),editable=bind('writable'),closed=not('renaming')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.WorkspaceManagement.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 when(all(ready,not(present('addTo'))),secondary('CannotCreate',choose('model.edit',str('Workbench.WorkspaceManagement.Create.Blocked'),str('Workbench.Shared.ReadOnly')))),
 when(not(equals('shown.length',0)),{part:'Workspaces',of:'List.Primary',props:{label:str('Workbench.WorkspaceManagement.List')},children:[
  {part:'WorkspaceItem',of:'ListItem.Primary',each:{of:bind('shown'),as:'x',key:bind('x.key')},props:{title:bind('x.name'),overline:bind('x.repositoryName'),supporting:bind('x.branch'),selected:equals('x.key',bind('selectedKey')),chevron:bind('narrow'),onSelect:event('choose',bind('x.key'))},slots:{trailing:[
   {...badge('Using',str('Workbench.RepositoryManagement.Using'),'Accent','Outlined'),when:bind('x.using')},
   {...badge('Removing',str('Workbench.WorkspaceManagement.Removing'),'Warning'),when:equals('x.state','Removing')},
   badge('Kind',bind('x.kind'),'Quiet','Outlined')
  ]}}
 ]}),
 when(equals('shown.length',0),state('NoWorkspaces',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.WorkspaceManagement.NoMatch'),str('Workbench.WorkspaceManagement.None'))))
]}
const count=(id:string,label:Value,of:string):Placed=>pair(id,label,str('Workbench.WorkspaceManagement.Count',{count:bind(of)}))
const reading:Placed={...sections('WorkspaceSections',str('Workbench.WorkspaceManagement.Sections'),bind('selectedKey'),[
 {id:'base',title:str('Workbench.WorkspaceManagement.Section.Base'),content:[
  pairs('BasePairs',pair('BaseRepository',str('Workbench.Entity.Repository'),bind('space.repositoryName')),pair('BaseKind',str('Workbench.WorkspaceManagement.Kind'),choose(equals('space.kind','Direct'),str('Workbench.WorkspaceManagement.Kind.Direct'),str('Workbench.WorkspaceManagement.Kind.Isolation'))),pair('BaseId',str('Workbench.WorkspaceManagement.Id'),bind('space.id'))),
  pairs('BaseVersion',pair('BaseBranch',str('Workbench.WorkspaceManagement.Branch'),bind('space.branch')),pair('BaseHead',str('Workbench.WorkspaceManagement.Head'),bind('space.head')))
 ]},
 {id:'activity',title:str('Workbench.WorkspaceManagement.Section.Activity'),content:[
  pairs('ActivityPairs',count('ActivityRunning',str('Workbench.WorkspaceManagement.Running'),'space.running'),count('ActivityDecisions',str('Workbench.WorkspaceManagement.Decisions'),'space.decisions'),count('ActivityChanges',str('Workbench.WorkspaceManagement.Changes'),'space.changes'),count('ActivityUnsent',str('Workbench.WorkspaceManagement.Unsent'),'space.unsent')),
  frame('ActivityActs',row,[
   when(bind('using'),button('ToChanges',str('Workbench.WorkspaceManagement.ToChanges'),event('leave',{to:'change'}))),
   when(bind('using'),button('ToWork',str('Workbench.WorkspaceManagement.ToWork'),event('leave',{to:'work'})))
  ]),
  when(all(not('using'),'usable'),secondary('ActivityAdvice',str('Workbench.WorkspaceManagement.ActivityAdvice'))),
  when(all(not('using'),not('usable'),equals('space.state','Ready')),secondary('RightAdvice',str('Workbench.WorkspaceManagement.RightAdvice'))),
  when(all(not('using'),equals('space.state','Removing')),secondary('HalfAdvice',str('Workbench.WorkspaceManagement.HalfAdvice')))
 ]},
 {id:'removal',title:str('Workbench.WorkspaceManagement.Section.Removal'),content:[
  when(equals('space.kind','Direct'),paragraph('DirectNote',str('Workbench.WorkspaceManagement.Removal.Direct'))),
  {group:[
   paragraph('RemovalNote',str('Workbench.WorkspaceManagement.Removal.Note',{branch:bind('space.branch')})),
   when(any(not(equals('space.changes',0)),not(equals('space.unsent',0))),paragraph('RemovalLoss',str('Workbench.WorkspaceManagement.Removal.Loss',{changes:bind('space.changes'),unsent:bind('space.unsent')}))),
   when(bind('using'),paragraph('RemovalUsing',str('Workbench.WorkspaceManagement.Removal.Using'))),
   when(not(equals('space.running',0)),paragraph('RemovalRunning',str('Workbench.WorkspaceManagement.Removal.Running',{count:bind('space.running')}))),
   when(equals('space.state','Removing'),paragraph('RemovalHalf',str('Workbench.WorkspaceManagement.Removal.Half'))),
   when(not(editable),secondary('RemovalDenied',str('Workbench.Shared.ReadOnly'))),
   {group:[
    when(equals('space.state','Ready'),field('RemovalName',str('Workbench.WorkspaceManagement.Removal.Confirm',{name:bind('space.name')}),'TextField.Primary',{value:bind('typed'),onChange:event('type')})),
    frame('RemovalActs',row,[button('Remove',choose(equals('space.state','Removing'),str('Workbench.WorkspaceManagement.Removal.Rest'),str('Workbench.WorkspaceManagement.Removal')),event('remove'),{disabled:not('confirmed')},'Danger')])
   ],when:all(editable,equals('space.running',0),not(present('pending')))}
  ],when:equals('space.kind','Isolation')}
 ]}
]),when:all(present('space'),closed)}
const editor:Placed={part:'Editor',of:'Frame.Primary',when:bind('renaming'),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',str('Workbench.WorkspaceManagement.Rename')),
 secondary('RenameNote',str('Workbench.WorkspaceManagement.Rename.Note')),
 field('NewName',str('Workbench.WorkspaceManagement.Rename.Name'),'TextField.Primary',{value:bind('draft'),onChange:event('write'),invalid:present('problem'),error:bind('problem')},true),
 failure,
 frame('EditorActs',{...row,Justify:'End'},[button('CancelRename',str('Standard.Action.Cancel'),event('askClose')),button('SaveName',str('Workbench.WorkspaceManagement.Rename.Save'),event('save'),{disabled:present('pending')},'Primary')])
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.WorkspaceManagement.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedKey'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...frame('DetailNames',row,[identifier('DetailId',bind('space.key')),{...badge('DetailUsing',str('Workbench.RepositoryManagement.Using'),'Accent','Outlined'),when:bind('using')}]),when:present('space')},
  frame('DetailActs',{...row,Gap:'L3'},[
   {group:[
    when(all(not('using'),'usable'),button('Use',str('Workbench.WorkspaceManagement.Use'),event('use',bind('space.repository'),bind('space.id')),undefined,'Primary')),
    when(all(editable,equals('space.state','Ready'),not(present('pending'))),button('Rename',str('Workbench.WorkspaceManagement.Rename'),event('beginRename')))
   ],when:all(present('space'),closed)}
  ])
 ]),
 when(present('space'),text('DetailTitle','HeadingSmall',bind('space.name'),{role:'Heading2',tone:'Strong'})),
 unsettled(),outcome
])]},children:[
 editor,reading,
 when(not(present('space')),state('NoWorkspace',choose(equals('selectedKey',''),'Unselected','Empty'),choose(equals('selectedKey',''),str('Workbench.WorkspaceManagement.Unselected'),str('Workbench.Shared.Missing',{id:bind('selectedKey')})),choose(equals('selectedKey',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
export default {
 id:'SCR-000031',
 name:'WorkspaceManagement',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  Arrival:{turn:'number',item:'text',part:'text?'},
  Place:{key:'text',repository:'text',repositoryName:'text',id:'text',name:'text',kind:'RepositoryManagement.SpaceKind',branch:'text',head:'text',state:'RepositoryManagement.SpaceState',changes:'number',unsent:'number',running:'number',decisions:'number'},
  Shown:{key:'text',name:'text',repositoryName:'text',branch:'text',kind:'RepositoryManagement.SpaceKind',state:'RepositoryManagement.SpaceState',using:'boolean'},
  Choice:{id:'text',label:'str'},
  Result:{target:'text',text:'str'}
 },
 properties:{
  model:{type:'RepositoryManagement.Model',note:'作業先の記録。リポジトリ管理（SCR-000030）と同じ値を渡す'},
  current:{type:'RepositoryManagement.Current?',note:'使用先。決まっていなければ省く'},
  arrival:{type:'Arrival?',note:'別の画面から渡された対象。「登録ID/作業領域ID」か、絞り込む登録ID。turn が変わったときだけ選び直す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  query:{type:'text',state:true,default:'',remember:'memoryId'},
  chosenRepository:{type:'text?',state:true,remember:'memoryId',note:'絞り込むリポジトリ。空の文字はすべて'},
  chosenKey:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ作業領域'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた番号'},
  typed:{type:'text',state:true,default:'',resets:['memoryId'],note:'削除の確認の入力'},
  renaming:{type:'boolean',state:true,default:false,resets:['memoryId'],note:'表示名の欄を開いているか'},
  draft:{type:'text',state:true,default:'',resets:['memoryId'],note:'表示名の入力'},
  was:{type:'text',state:true,default:'',resets:['memoryId'],note:'欄を開いたときの表示名。ほかの人が先に変えていれば、組み込む側が断る'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  failure:{type:'str?',state:true,note:'保存できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの欄から出した、結果が分からない依頼の番号。この依頼の結果だけで、欄を閉じる'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  places:{type:'Place[]',get:({model}:Scope)=>placesOf(model)},
  repository:{type:'text',note:'絞り込んでいるリポジトリ。最初は使用中のもの',get:({arrival,fresh,chosenRepository,model,current}:Scope)=>fresh&&arrival?arrival.item.split('/')[0]??'':chosenRepository??current?.repository??''},
  filtered:{type:'boolean',get:({query,repository}:Scope)=>!!query.trim()||!!repository},
  shown:{type:'Shown[]',get:({places,query,repository,model,current}:Scope):readonly Shown[]=>{const q=query.trim().toLowerCase(),now=currentOf(current);return places.filter(x=>(!repository||x.repository===repository)&&(x.key+' '+x.name+' '+x.branch).toLowerCase().includes(q)).map(x=>({key:x.key,name:x.name,repositoryName:x.repositoryName,branch:x.branch,kind:x.kind,state:x.state,using:x.key===now}))}},
  selectedKey:{type:'text',note:'選んだ作業領域。まだ選んでいないときは、使用中のもの、なければ一覧の先頭',get:({arrival,fresh,chosenKey,shown}:Scope)=>fresh&&arrival?.item.includes('/')?arrival.item:(!fresh&&chosenKey!==undefined?chosenKey:(shown.find(x=>x.using)??shown[0])?.key??'')},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({arrival,fresh,chosenStep}:Scope)=>fresh?arrival?.item.includes('/')?1:0:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  space:{type:'Place?',get:({places,selectedKey}:Scope)=>places.find(x=>x.key===selectedKey)},
  using:{type:'boolean',note:'選んだ作業領域が、使用中か',get:({selectedKey,model,current}:Scope)=>selectedKey===currentOf(current)},
  usable:{type:'boolean',note:'使用先にできるか。権限を確かめたリポジトリで、削除の途中ではないもの',get:({space,model}:Scope)=>space?.state==='Ready'&&['Write','Read'].includes(model.repositories.find(x=>x.id===space.repository)?.right??'')},
  confirmed:{type:'boolean',note:'削除する対象を、入力で確かめたか。途中の削除の続きでは求めない',get:({space,typed}:Scope)=>!!space&&(space.state==='Removing'||typed===space.name)},
  pending:{type:'RepositoryManagement.Request[]',get:({model,selectedKey}:Scope)=>model.requests.filter(x=>x.target===selectedKey)},
  made:{type:'RepositoryManagement.Request[]',note:'まだ対象のない、作成の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target.startsWith('create:'))},
  notice:{type:'str?',get:({result,selectedKey}:Scope)=>result?.target===selectedKey?result.text:undefined},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedKey}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedKey)?result.text:undefined},
  writable:{type:'boolean',note:'選んだ作業領域のリポジトリに、書き込めるか',get:({space,model}:Scope)=>model.edit&&model.repositories.find(x=>x.id===space?.repository)?.right==='Write'},
  addTo:{type:'text',note:'作業領域を加えるリポジトリ。絞り込んでいるもの、なければ選んだ作業領域のもの。書き込めなければ空',get:({model,repository,space}:Scope)=>{const id=repository||space?.repository;return model.edit&&model.repositories.some(x=>x.id===id&&x.right==='Write')?id??'':''}},
  problem:{type:'str?',note:'表示名の誤り',get:({checked,draft,space,places}:Scope)=>!checked?undefined:nameProblem(draft,places.filter(x=>x.repository===space?.repository&&x.key!==space.key))},
  repositories:{type:'Choice[]',get:({model}:Scope)=>[{id:'',label:str('Workbench.Shared.All')},...model.repositories.map(x=>({id:x.id,label:x.name}))]},
  written:{type:'boolean',note:'書きかけの表示名があるか',get:({renaming,draft,space}:Scope)=>renaming&&draft!==(space?.name??'')}
 },
 events:{
  execute:{args:['RepositoryManagement.Command'],returns:'RepositoryManagement.Outcome',note:'改名・削除と、結果の照会の要求。答え方は、リポジトリ管理（SCR-000030）と同じ'},
  use:{args:['text','text'],note:'使用先を、この登録IDと作業領域IDへ替える要求。成立したら current を替える'},
  create:{args:['text'],note:'登録IDのリポジトリに、Isolation を加える画面を開く要求'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['RepositoryManagement.Reference'],note:'使用中の作業領域の、変更・作業へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'選択中の作業領域。なければ、絞り込んでいるリポジトリを添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedKey,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedKey,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  keep:{args:['text','number'],note:'利用者の選択として覚える。対象のない結果は、次の対象を選んだら消す',run:({arrival,repository,result,setResult,setChosenRepository,setChosenKey,setChosenStep,setTaken,sides,display,setDisplay}:Methods,key:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenRepository(repository);setChosenKey(key);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  search:{args:['text'],note:'条件を変える。選んでいる作業領域は、条件から外れても替えない',run:({selectedKey,step,keep,setQuery}:Methods,value:string)=>{keep(selectedKey,step);setQuery(value)}},
  filterRepository:{args:['text'],run:({selectedKey,step,keep,setChosenRepository}:Methods,id:string)=>{keep(selectedKey,step);setChosenRepository(id)}},
  clearTerms:{run:({filterRepository,setQuery}:Methods)=>{filterRepository('');setQuery('')}},
  choose:{args:['text'],note:'別の作業領域を選ぶ。書きかけの入力があれば、先に確かめる',run:({selectedKey,written,keep,setRenaming,setTyped,ask}:Methods,key:string)=>{
   if(key!==selectedKey&&written){ask('Discard',{next:key});return}
   if(key!==selectedKey){setRenaming(false);setTyped('')}
   keep(key,1)
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedKey,shown,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedKey,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=shown.findIndex(x=>x.key===selectedKey);if(at<0||!children.Workspaces?.focus(at))children.Listing?.focus()})
  }},
  leave:{args:['RepositoryManagement.Reference'],note:'参照先へ移る前に、いまの選択を覚える',run:({selectedKey,keep,open}:Methods,to:Parameters<Methods['open']>[0])=>{keep(selectedKey,1);open(to)}},
  type:{args:['text'],run:({setTyped}:Methods,value:string)=>setTyped(value)},
  write:{args:['text'],run:({setDraft}:Methods,value:string)=>setDraft(value)},
  beginRename:{run:({space,writable,pending,setSent,selectedKey,keep,setRenaming,setDraft,setWas,setChecked,setFailure,setResult,afterUpdate,reveal,children}:Methods)=>{
   if(!space||!writable||pending.length)return
   setSent(undefined);keep(selectedKey,1);setDraft(space.name);setWas(space.name);setChecked(false);setFailure(undefined);setResult(undefined);setRenaming(true)
   reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('Discard',{next:''});else close()}},
  close:{note:'表示名の欄を閉じ、詳細へ戻る',run:({setRenaming,setFailure,afterUpdate,reveal,children}:Methods)=>{setRenaming(false);setFailure(undefined);reveal('Second');afterUpdate(()=>children.Detail?.focus())}},
  save:{run:({space,draft,was,places,pending,setSent,execute,setChecked,setFailure,setResult,close,afterUpdate,reveal,children}:Methods)=>{
   setChecked(true)
   if(!space||pending.length||nameProblem(draft,places.filter(x=>x.repository===space.repository&&x.key!==space.key)))return
   const r=execute({do:'rename',repository:space.repository,workspace:space.id,name:draft.trim(),was})
   if(r.status==='Done'){setResult({target:space.key,text:r.text});close()}
   else{setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown'){reveal('Second');afterUpdate(()=>children.Editor?.focus())}}
  }},
  remove:{note:'Isolation を消す。消えたら、結果を一覧の側で示す',run:({space,confirmed,writable,pending,execute,setTyped,keep,setResult,afterUpdate,reveal,children}:Methods)=>{
   if(!space||!confirmed||space.kind!=='Isolation'||!writable||pending.length||space.running)return
   const r=execute({do:'removeIsolation',repository:space.repository,workspace:space.id,head:space.head,changes:space.changes,unsent:space.unsent})
   setTyped('')
   if(r.status==='Done'){keep('',0);setResult({target:'',text:r.text});reveal('First');afterUpdate(()=>children.Listing?.focus())}
   else{setResult({target:space.key,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text});reveal('Second');afterUpdate(()=>children.Detail?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの欄から出した依頼だけで欄を閉じる',run:({execute,made,selectedKey,sent,setSent,setFailure,setResult,close,afterUpdate,reveal,children}:Methods,id:string)=>{
   const at=made.some(x=>x.id===id)?'':selectedKey,r=execute({do:'inquire',request:id})
   setResult({target:at,text:r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text})
   if(r.status!=='Unknown'){reveal(at?'Second':'First');afterUpdate(()=>(at?children.Editor??children.Detail:children.Listing)?.focus())}
   if(id!==sent||r.status==='Unknown')return
   setSent(undefined)
   if(r.status==='Done')close();else setFailure(r.text)
  }},
  detachView:{note:'入力と確認は渡さない',run:({repository,selectedKey,detach}:Methods)=>detach([...selectedKey||repository?[{key:'item',value:selectedKey||repository}]:[]])},
  update:{run:({refresh:again,selectedKey,setResult}:Methods)=>{const ok=again();setResult({target:selectedKey,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children,sides}:Methods)=>((narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 guards:{LeaveGuard:{when:'written',ask:'LeaveWithInput'}},
 asking:{resets:['memoryId']},
 messages:{
  Discard:{key:'K004',note:'書きかけの表示名を残したまま、欄を閉じるか、別の作業領域を選ぶ前。next は選ぼうとした作業領域',args:{next:'text'},events:asked,
   confirm:({setRenaming,setTyped,keep,close}:Methods,{next}:Asked<'Discard'>)=>{if(next){setRenaming(false);setTyped('');keep(next,1)}else close()},
   priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K006',note:'書きかけの表示名を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.WorkspaceManagement.LeaveLoss'))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,closed,present('addTo')),button('Create',str('Workbench.WorkspaceManagement.Create'),event('create',bind('addTo')))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.WorkspaceManagement.List'),second:str('Workbench.WorkspaceManagement.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.WorkspaceManagement.Search'),keepClear:true,value:bind('query'),onChange:event('search'),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('places.length')},children:[
    {part:'ByRepository',of:'Select.Compact',props:{label:str('Workbench.Entity.Repository'),value:bind('repository'),options:bind('repositories'),onChange:event('filterRepository')}}
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.WorkspaceManagement.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.WorkspaceManagement.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
/** 表示名の誤り。others は、同じリポジトリのほかの作業領域。 */
function nameProblem(value:string,others:readonly Readonly<{name:string}>[]){
 const text=value.trim()
 if(!text)return str('Workbench.Shared.Required',{name:str('Workbench.WorkspaceManagement.Rename.Name')})
 if(text.length>128)return str('Workbench.WorkspaceManagement.Name.Long')
 return others.some(x=>x.name===text)?str('Workbench.WorkspaceManagement.Name.Used'):undefined
}
