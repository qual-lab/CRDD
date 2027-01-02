import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Choice,Config,Provider,Reference,RoleId,SettingsMethods as Methods,SettingsScope as Scope,View} from '@ui/Workbench/screens/SCR-000033'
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
const scrolling={Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None',Gap:'None'}}}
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
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
export const views=[
 {id:'general',label:str('Workbench.Settings.View.General')},
 {id:'ai',label:str('Workbench.Settings.View.Ai')},
 {id:'tools',label:str('Workbench.Settings.View.Tools')},
 {id:'network',label:str('Workbench.Settings.View.Network')}
] as const
const roles=['executor','independent_reviewer'] as const,levels=['low','medium','high'] as const
const name=str('Workbench.Function.Settings')
const roleNames:Readonly<Record<RoleId,Str>>={executor:str('Workbench.Settings.Role.Executor'),independent_reviewer:str('Workbench.Settings.Role.Reviewer')}
const levelNames:Readonly<Record<string,Str>>={low:str('Workbench.Settings.Level.Low'),medium:str('Workbench.Settings.Level.Medium'),high:str('Workbench.Settings.Level.High')}
const base=str('Workbench.Settings.Default')
const none:Choice={provider:'',model:'',effort:''}
const blank={id:'',label:''} as const
const empty:Config={works:[],picks:[]}
const ready=equals('model.status','Ready'),editable=all('model.edit',not(present('pending'))),reading=equals('mode','none')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.Settings.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 {part:'Works',of:'List.Primary',props:{label:str('Workbench.Settings.List')},children:[
  {part:'WorkItem',of:'ListItem.Primary',each:{of:bind('rows'),as:'x',key:bind('x.key')},props:{title:bind('x.label'),overline:bind('x.id'),supporting:str('Workbench.Settings.Row',{executor:bind('x.executor'),reviewer:bind('x.reviewer')}),selected:equals('x.id',bind('workId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{trailing:[
   {...badge('Dirty',str('Workbench.Settings.Dirty'),'Warning'),when:bind('x.changed')}
  ]}}
 ]},
 when(equals('config.works.length',0),frame('NoWorksFrame',{...stack,PaddingBlock:'L6',PaddingInline:'L6'},[secondary('NoWorks',str('Workbench.Settings.NoWorks'))]))
]}
const picked=(id:string,key:'provider'|'model'|'effort',label:Value,options:string):Placed=>field(id,label,'Select.Primary',{value:bind('r.choice.'+key),options:bind(options),onChange:event('pick',bind('r.role'),key,raised()),disabled:not('r.open')})
const cards:Placed={part:'RoleCard',of:'Container.Card',each:{of:bind('cards'),as:'r',key:bind('r.role')},children:[frame('RoleBody',stack,[
 frame('RoleHead',line,[
  strong('RoleName',bind('r.label')),
  when(all(editable,not(equals('workId',''))),button('Own',choose('r.own',str('Workbench.Settings.Inherit'),str('Workbench.Settings.Own')),event('switchOwn',bind('r.role'))))
 ]),
 when(all(not(equals('workId','')),not('r.own')),paragraph('Inherited',str('Workbench.Settings.Inherited',{choice:bind('r.said')}))),
 {...frame('RoleFields',{...row,Align:'Start'},[picked('Provider','provider',str('Workbench.Settings.Provider'),'r.providers'),picked('ModelName','model',str('Workbench.Settings.Model'),'r.models'),picked('Effort','effort',str('Workbench.Settings.Effort'),'r.efforts')]),when:any(equals('workId',''),'r.own')},
 when(present('r.lack'),{...paragraph('RoleLack',bind('r.lack')),props:{role:'Alert'}})
])]}
const reader:Placed={...sections('AiSections',str('Workbench.Settings.Sections'),bind('workId'),[
 {id:'choice',title:str('Workbench.Settings.Section.Choice'),content:[
  cards,
  when(all(equals('workId',''),present('followers')),paragraph('Followers',str('Workbench.Settings.Followers',{names:bind('followers')}))),
  secondary('ChoiceNote',str('Workbench.Settings.Choice.Note'))
 ]},
 {id:'changes',title:str('Workbench.Settings.Section.Changes'),content:[
  when(equals('changes.length',0),secondary('NoChanges',str('Workbench.Settings.NoChanges'))),
  {part:'Change',of:'Container.Card',each:{of:bind('changes'),as:'c',key:bind('c.key')},children:[frame('ChangeBody',stack,[
   strong('ChangeName',bind('c.label')),
   pairs('ChangePairs',pair('Before',str('Workbench.Settings.Before'),bind('c.before')),pair('After',str('Workbench.Settings.After'),bind('c.after'))),
   {group:[paragraph('Clash',str('Workbench.Settings.Clash')),frame('ClashActs',row,[
    button('KeepMine',str('Workbench.Settings.Clash.Mine'),event('decide',bind('c.key'),true),{disabled:present('pending')}),
    button('TakeLatest',str('Workbench.Settings.Clash.Latest'),event('decide',bind('c.key'),false),{disabled:present('pending')})
   ])],when:bind('c.clash')},
   when(present('c.spread'),secondary('Spread',str('Workbench.Settings.Spread',{names:bind('c.spread')})))
  ])]}
 ]},
 {id:'effect',title:str('Workbench.Settings.Section.Effect'),content:[
  paragraph('EffectNote',str('Workbench.Settings.Effect.Note')),
  pairs('EffectPairs',pair('SavedAt',str('Workbench.Settings.SavedAt'),choose(present('model.ai.saved'),bind('model.ai.saved'),str('Workbench.Settings.NotSaved'))),pair('Running',str('Workbench.Settings.Running'),str('Workbench.Settings.Running.Count',{count:bind('model.ai.running')})))
 ]}
]),when:reading}
const acts=(run:Value):Placed=>frame('EditorActs',{...row,Justify:'End'},[button('CancelEdit',choose('model.edit',str('Standard.Action.Cancel'),str('Standard.Action.Close')),event('askClose')),{...button('Apply',run,event('apply'),{disabled:present('pending')},'Primary'),when:bind('model.edit')}])
const editor:Placed={part:'Editor',of:'Frame.Primary',when:not(reading),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',choose(equals('mode','add'),str('Workbench.Settings.Add'),choose(equals('mode','rename'),str('Workbench.Settings.Rename'),str('Workbench.Settings.Json')))),
 secondary('EditorNote',str('Workbench.Settings.Editor.Note')),
 when(equals('mode','add'),field('NewWorkId',str('Workbench.Settings.WorkId'),'TextField.Primary',{value:bind('input.id'),onChange:event('fill','id',raised()),description:str('Workbench.Settings.WorkId.Note')},true)),
 when(any(equals('mode','add'),equals('mode','rename')),field('NewWorkName',str('Workbench.Settings.WorkName'),'TextField.Primary',{value:bind('input.label'),onChange:event('fill','label',raised())},true)),
 when(equals('mode','json'),field('JsonText',str('Workbench.Settings.Json.Label'),'TextArea.Primary',{value:bind('json'),code:true,rows:18,readOnly:not(editable),onChange:event('writeJson')})),
 failure,
 acts(str('Workbench.Settings.Apply'))
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.Settings.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('workId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...identifier('DetailId',bind('workId'),'Copyable'),when:present('work')},
  frame('DetailActs',{...row,Gap:'L3'},[
   {group:[button('RenameWork',str('Workbench.Settings.Rename'),event('begin','rename')),button('RemoveWork',str('Workbench.Settings.Remove'),event('askRemove'),undefined,'Danger')],when:all(editable,present('work'),reading)}
  ])
 ]),
 text('DetailTitle','HeadingSmall',choose(present('work'),bind('work.label'),base),{role:'Heading2',tone:'Strong'})
])]},children:[editor,reader]}
const bar:Placed={...frame('SaveBar',{...line,PaddingBlock:'L4',PaddingInline:'L6'},[
 text('DraftState','BodyMedium',choose(equals('changes.length',0),str('Workbench.Settings.Clean'),str('Workbench.Settings.Unsaved',{count:bind('changes.length')})),{role:'Status'}),
 frame('SaveActs',row,[
  button('SeeChanges',str('Workbench.Settings.SeeChanges'),event('seeChanges'),{disabled:any(equals('changes.length',0),not(reading))}),
  button('DiscardDraft',str('Workbench.Settings.DiscardDraft'),event('askDiscard'),{disabled:any(not(present('draft')),present('pending'))},'Danger'),
  button('Save',str('Workbench.Settings.Save'),event('save'),{disabled:any(equals('changes.length',0),present('pending'),not(reading))},'Primary')
 ])
]),when:bind('model.edit')}
const page=(id:'General'|'ToolSettings'|'Network',label:Value,...children:readonly Placed[]):Placed=>({part:id,of:'Container.Panel',props:{label,memoryId:concat(bind('memoryId'),' '+id)},appearance:scrolling,children:[frame(id+'Body',{WidthMode:'Fill',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'},[...children,secondary(id+'ReadOnly',str('Workbench.Settings.Fixed'))])]})
const setting=(id:string,label:Value,unit:(value:ReturnType<typeof bind>)=>ReturnType<typeof days>,path:string):Placed=>pair(id,label,choose(path+'.saved',unit(bind(path+'.value')),str('Workbench.Settings.Defaulted',{value:unit(bind(path+'.value'))})))
const days=(value:ReturnType<typeof bind>)=>str('Workbench.Settings.Days',{value})
const general:Placed=when(equals('view','general'),page('General',str('Workbench.Settings.View.General'),
 strong('IdentityTitle',str('Workbench.Settings.Identity')),
 pairs('IdentityPairs',pair('ProjectId',str('Workbench.Settings.ProjectId'),bind('model.general.project')),pair('RepositoryId',str('Workbench.Settings.RepositoryId'),bind('model.general.repository')),pair('RepositoryRole',str('Workbench.Settings.RepositoryRole'),bind('model.general.role'))),
 strong('SharedTitle',str('Workbench.Settings.Shared')),
 paragraph('SharedNote',str('Workbench.Settings.Shared.Note')),
 frame('SharedActs',row,[
  button('ToService',str('Workbench.Settings.ToService'),event('leave',{to:'service'})),
  when(bind('model.general.administers'),button('ToMigration',str('Workbench.Settings.ToMigration'),event('leave',{to:'migration'}))),
  when(bind('model.general.administers'),button('ToClosure',str('Workbench.Settings.ToClosure'),event('leave',{to:'closure'})))
 ]),
 when(not('model.general.administers'),secondary('SharedDenied',str('Workbench.Settings.Shared.Denied')))
))
const tools:Placed=when(equals('view','tools'),page('ToolSettings',str('Workbench.Settings.View.Tools'),
 strong('HistoryTitle',str('Workbench.Settings.History')),
 pairs('HistoryPairs',setting('HistoryDays',str('Workbench.Settings.HistoryDays'),days,'model.tools.history'),setting('AiHistoryDays',str('Workbench.Settings.AiHistoryDays'),days,'model.tools.aiHistory'),setting('TechnicalDays',str('Workbench.Settings.TechnicalDays'),days,'model.tools.technical')),
 strong('ReviewTitle',str('Workbench.Settings.Review')),
 setting('Fixes',str('Workbench.Settings.Fixes'),value=>str('Workbench.Settings.Times',{value}),'model.tools.fixes'),
 secondary('FixesNote',str('Workbench.Settings.Fixes.Note'))
))
const network:Placed=when(equals('view','network'),page('Network',str('Workbench.Settings.View.Network'),
 strong('HostTitle',str('Workbench.Settings.Hosts')),
 paragraph('HostNote',str('Workbench.Settings.Hosts.Note')),
 when(equals('model.network.state','Failure'),state('HostFailure','Failure',str('Workbench.Settings.Hosts.Failure'),str('Workbench.Settings.Hosts.FailureAdvice'))),
 when(equals('model.network.state','Unset'),paragraph('HostUnset',str('Workbench.Settings.Hosts.Unset'))),
 when(equals('model.network.state','Empty'),state('HostEmpty','Empty',str('Workbench.Settings.Hosts.Empty'))),
 when(any(equals('model.network.state','Unset'),equals('model.network.state','Allowed')),{part:'HostList',of:'List.Primary',props:{label:str('Workbench.Settings.Hosts')},children:[{part:'HostItem',of:'ListItem.Primary',each:{of:bind('model.network.hosts'),as:'x',key:bind('x')},props:{title:bind('x')}}]})
))
const ai:Placed={group:[
 {...frame('AiNotices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[
  unsettled(),outcome,
  when(present('problem'),{...paragraph('SaveProblem',bind('problem')),props:{role:'Alert'}}),
  {...frame('Moved',line,[paragraph('MovedNote',str('Workbench.Settings.Moved')),button('Rebase',str('Workbench.Settings.Rebase'),event('rebase'))],{role:'Status'}),when:bind('moved')},
  when(equals('model.ai.state','Unset'),paragraph('UnsetNote',str('Workbench.Settings.Unset'))),
  when(not('model.edit'),secondary('AiReadOnly',str('Workbench.Shared.ReadOnly')))
 ]),when:any(present('pending'),present('notice'),present('problem'),'moved',equals('model.ai.state','Unset'),not('model.edit'))},
 {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.Settings.List'),min:30,visibility:choose(all(not('narrow'),equals('display','Second')),'Collapsed','Visible')},
     {name:str('Workbench.Settings.Detail'),min:30,visibility:choose(all(not('narrow'),equals('display','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
 bar
],when:all(equals('view','ai'),not(equals('model.ai.state','Failure')))}
export default {
 id:'SCR-000033',
 name:'Settings',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  View:views.map(x=>x.id),
  Status:['Ready','Loading','Failure','Denied'],
  RoleId:[...roles],
  // 空の文字は、まだ選んでいない。
  Choice:{provider:'text',model:'text',effort:'text'},
  ChoiceKey:['provider','model','effort'],
  Work:{id:'text',label:'text'},
  // work が空なら、その役割の既定値。
  Pick:{role:'RoleId',work:'text',choice:'Choice'},
  Config:{works:'Work[]',picks:'Pick[]'},
  AiState:['Ready','Unset','Failure'],
  // revision は保存した版。saved は最後に保存した人と時。running は進行中の実行の数。
  Ai:{state:'AiState',revision:'text',config:'Config',saved:'text?',running:'number'},
  Provider:{id:'text',label:'text',models:'text[]'},
  General:{project:'text',repository:'text',role:'text',administers:'boolean'},
  // saved が false なら、設定がなく既定値を使っている。
  Setting:{value:'number',saved:'boolean'},
  Tools:{history:'Setting',aiHistory:'Setting',technical:'Setting',fixes:'Setting'},
  NetworkState:['Allowed','Empty','Unset','Failure'],
  Network:{state:'NetworkState',hosts:'text[]'},
  Request:{id:'text',target:'text',label:'text',command:'Command'},
  Model:{status:'Status',edit:'boolean',general:'General',ai:'Ai',catalog:'Provider[]',tools:'Tools',network:'Network',requests:'Request[]'},
  // revision は、下書きのもとにした版。いまの版と違えば、置く側が断る。
  Command:[{do:['save'],config:'Config',revision:'text'},{do:['inquire'],request:'text'}],
  OutcomeStatus:['Done','Refused','Unknown'],
  Outcome:{status:'OutcomeStatus',text:'text',request:'text?'},
  ReferenceTo:['service','migration','closure'],
  Reference:{to:'ReferenceTo'},
  Option:{id:'text',label:'str'},
  Card:{role:'RoleId',label:'str',own:'boolean',open:'boolean',choice:'Choice',said:'str',providers:'Option[]',models:'Option[]',efforts:'Option[]',lack:'str?'},
  Row:{key:'text',id:'text',label:'str',executor:'str',reviewer:'str',changed:'boolean'},
  Change:{key:'text',work:'text',label:'str',before:'str',after:'str',spread:'text?',clash:'boolean'},
  Input:{id:'text',label:'text'},
  InputKey:['id','label'],
  Mode:['none','add','rename','json']
 },
 properties:{
  model:{type:'Model',note:'使用中のリポジトリの設定。保存済みの値だけを渡す。下書きは画面が持つ'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・位置を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  initialView:{type:'text?',note:'最初の表示。別に開いた表示が、元の表示から始めるために使う。知らない値なら、いつもの最初の表示'},
  view:{type:'View',state:true,initial:({initialView}:Pick<Scope,'initialView'>)=>views.find(x=>x.id===initialView)?.id??'ai',remember:'memoryId'},
  initialWork:{type:'text',default:'',note:'最初に選ぶ分類。別に開いた表示が使う'},
  chosenWork:{type:'text',state:true,initial:({initialWork}:Pick<Scope,'initialWork'>)=>initialWork,remember:'memoryId',note:'選んでいる分類。空の文字は既定値'},
  step:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で見せる段。0 は一覧、1 は詳細'},
  draft:{type:'Config?',state:true,resets:['memoryId'],note:'保存していない選択。まだ変えていないときは持たない'},
  before:{type:'Config',state:true,initial:()=>empty,resets:['memoryId'],note:'下書きのもとにした、保存済みの選択'},
  clashes:{type:'text[]',state:true,default:[],resets:['memoryId'],note:'自分と別の保存の両方が変え、どちらを使うか決めていない差'},
  basis:{type:'text',state:true,default:'',resets:['memoryId'],note:'下書きのもとにした、保存済みの版'},
  stash:{type:'Pick[]',state:true,default:[],resets:['memoryId'],note:'既定値に戻す前の、分類だけの選択。もう一度変えるときに使う'},
  mode:{type:'Mode',state:true,default:'none',resets:['memoryId'],note:'開いている入力'},
  input:{type:'Input',state:true,initial:()=>blank,resets:['memoryId']},
  json:{type:'text',state:true,default:'',resets:['memoryId']},
  opened:{type:'text',state:true,default:'',resets:['memoryId'],note:'JSON を開いたときの文字。書き換えたかを見分ける'},
  source:{type:'Config',state:true,initial:()=>empty,resets:['memoryId'],note:'JSON か名前の変更を開いたときの選択。開いている間に選択が変わったら、書き換えた項目だけを載せ直すもとにする'},
  checked:{type:'boolean',state:true,default:false,note:'選び残しを示すか'},
  failure:{type:'str?',state:true,note:'下書きに反映できなかった理由'},
  problem:{type:'str?',state:true,note:'保存できなかった理由'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  config:{type:'Config',note:'いま示す選択。下書きがあれば下書き',get:({draft,model}:Scope)=>draft??model.ai.config},
  workId:{type:'text',note:'選んでいる分類。消えていれば既定値',get:({config,chosenWork}:Scope)=>config.works.some(x=>x.id===chosenWork)?chosenWork:''},
  work:{type:'Work?',get:({config,workId}:Scope)=>config.works.find(x=>x.id===workId)},
  pending:{type:'Request[]',get:({model}:Scope)=>model.requests},
  moved:{type:'boolean',note:'下書きの間に、別の保存で設定が変わったか',get:({draft,basis,model}:Scope)=>!!draft&&basis!==model.ai.revision},
  rows:{type:'Row[]',get:({config,model}:Scope):Scope['rows']=>['',...config.works.map(x=>x.id)].map(id=>({key:'w:'+id,id,label:nameOf(config,id),executor:shortOf(config,'executor',id),reviewer:shortOf(config,'independent_reviewer',id),changed:changedIn(model.ai.config,config,id)}))},
  cards:{type:'Card[]',get:({config,workId,model,mode,checked}:Scope):Scope['cards']=>roles.map(role=>{
   const own=pickOf(config,role,workId),choice=own??pickOf(config,role,'')??none
   return {role,label:roleNames[role],own:!!own&&!!workId,open:model.edit&&!model.requests.length&&mode==='none',choice,said:said(choice),providers:optionsOf(model.catalog.map(x=>({id:x.id,label:str('Workbench.Settings.Raw',{value:x.label})}))),models:optionsOf((model.catalog.find(x=>x.id===choice.provider)?.models??[]).map(id=>({id,label:str('Workbench.Settings.Raw',{value:id})}))),efforts:optionsOf(levels.map(id=>({id,label:levelNames[id]??unset}))),...(checked&&(own||!workId)&&!whole(choice)?{lack:str('Workbench.Settings.Lack')}:{})}
  })},
  followers:{type:'text',note:'既定値を継承している分類',get:({config}:Scope)=>config.works.filter(x=>roles.some(role=>!pickOf(config,role,x.id))).map(x=>x.label).join('、')},
  changes:{type:'Change[]',note:'保存済みの値との差',get:({draft,clashes,model}:Scope)=>draft?changesOf(model.ai.config,draft,clashes):[]},
  written:{type:'boolean',note:'下書きに反映していない入力があるか',get:({mode,input,json,opened,source}:Scope)=>mode==='add'?!!(input.id||input.label):mode==='rename'?input.label!==source.works.find(x=>x.id===input.id)?.label:mode==='json'&&json!==opened}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'下書きの保存と、結果の照会の要求。渡す側は、いまの版と権限を確かめ直す。成立したら model を替え、版か権限が変わっていれば何もせずに Refused と理由を返す。結果が分からなければ Unknown とし、model.requests に加える'},
  refresh:{returns:'boolean',note:'最新の設定を取り直す要求。取り直せたら true'},
  open:{args:['Reference'],note:'共有環境の、状態・移行・閉鎖の画面へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'区分と、選択中の分類を添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({setDisplay}:Methods,to:Methods['display'])=>setDisplay(to)},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,display,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&display!=='Both'&&display!==side)setDisplay('Both')}},
  changeView:{args:['text'],note:'区分を替える。下書きと入力は残す',run:({setView}:Methods,id:string)=>setView(id as View)},
  write:{args:['Config'],note:'下書きにする。保存済みの値と同じになったら、下書きをやめる。結果が分からない保存がある間は、変えない',run:({draft,model,setBefore,setClashes,setDraft,setBasis,setNotice,setProblem}:Methods,to:Config)=>{
   if(model.requests.length)return
   if(!draft){setBasis(model.ai.revision);setBefore(()=>model.ai.config);setClashes([])}
   setNotice(undefined);setProblem(undefined)
   setDraft(()=>changesOf(model.ai.config,to).length?to:undefined)
  }},
  choose:{args:['text'],run:({workId,written,go,setStep,ask}:Methods,id:string)=>{if(id===workId)setStep(1);else if(written)ask('DiscardInput',{next:'w:'+id});else go('w:'+id)}},
  go:{args:['text'],note:'入力を確かめた後に、分類を選ぶか、入力を閉じる',run:({close,setMode,setFailure,setChosenWork,setStep}:Methods,next:string)=>{
   if(!next){close();return}
   setMode('none');setFailure(undefined);setChosenWork(next.slice(2));setStep(1)
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({workId,rows,setStep,afterUpdate,children}:Methods,to:number)=>{
   setStep(to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=rows.findIndex(x=>x.id===workId);if(at<0||!children.Works?.focus(at))children.Listing?.focus()})
  }},
  leave:{args:['Reference'],run:({open}:Methods,to:Reference)=>open(to)},
  pick:{args:['RoleId','ChoiceKey','text'],note:'選択を下書きに入れる。提供元を替えたらモデルと推論の強さを、モデルを替えたら推論の強さを選び直す',run:({config,workId,write}:Methods,role:RoleId,key:keyof Choice,value:string)=>{
   const old=pickOf(config,role,workId)??none
   if(old[key]!==value)write(withPick(config,role,workId,key==='provider'?{provider:value,model:'',effort:''}:key==='model'?{...old,model:value,effort:''}:{...old,effort:value}))
  }},
  switchOwn:{args:['RoleId'],note:'分類だけの選択を始めるか、既定値に戻す。戻す前の選択は、開いている間だけ覚える',run:({config,workId,stash,setStash,write}:Methods,role:RoleId)=>{
   const own=pickOf(config,role,workId)
   if(own){setStash([...stash.filter(x=>x.role!==role||x.work!==workId),{role,work:workId,choice:own}]);write({...config,picks:config.picks.filter(x=>x.role!==role||x.work!==workId)});return}
   write(withPick(config,role,workId,stash.find(x=>x.role===role&&x.work===workId)?.choice??pickOf(config,role,'')??none))
  }},
  begin:{args:['Mode'],note:'入力を開く',run:({config,work,setMode,setInput,setJson,setOpened,setSource,setFailure,setStep,afterUpdate,reveal,children}:Methods,mode:Methods['mode'])=>{
   setFailure(undefined);setInput(mode==='rename'&&work?{id:work.id,label:work.label}:blank)
   setSource(()=>config)
   if(mode==='json'){setJson(()=>toJson(config));setOpened(()=>toJson(config))}
   setMode(mode);setStep(1);reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  fill:{args:['InputKey','text'],run:({setInput}:Methods,key:'id'|'label',value:string)=>setInput(old=>({...old,[key]:value}))},
  writeJson:{args:['text'],run:({setJson}:Methods,value:string)=>setJson(value)},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('DiscardInput',{next:''});else close()}},
  close:{note:'入力を閉じ、選択の表示へ戻る',run:({setMode,setSource,setFailure,afterUpdate,reveal,children}:Methods)=>{setMode('none');setSource(()=>empty);setFailure(undefined);reveal('Second');afterUpdate(()=>children.AiSections?.visit('choice'))}},
  apply:{note:'入力を確かめて、下書きへ反映する。保存はしない。JSON を開いている間に選択が変わっていれば、書き換えた項目だけを載せ直し、両方が変えた項目は、どちらを使うか選んでもらう',run:({mode,input,json,source,draft,clashes,config,work,model,write,setClashes,setChosenWork,setStash,setFailure,setNotice,close}:Methods)=>{
   if(!model.edit||model.requests.length)return
   // 開いている間に変わった選択へ載せ直す。
   const put=(mine:Config)=>{const to=rebased(source,mine,config);write(to.config);setClashes([...new Set([...draft?clashes:[],...to.clashes])])}
   if(mode==='json'){
    const read=fromJson(json,model.catalog)
    if(!read.config){setFailure(read.problem);return}
    setStash([])
    put(read.config)
   }else{
    const label=input.label.trim(),id=mode==='rename'?work?.id??'':input.id.trim()
    if(!label||!idShape.test(id)||mode==='add'&&config.works.some(x=>x.id===id)){setFailure(str('Workbench.Settings.Input.Problem'));return}
    if(mode==='add')write({...config,works:[...config.works,{id,label}]})
    else{
     const was=source.works.find(x=>x.id===id)?.label
     // 変えていなければ、開いている間に変わった名前を残す。両方が変えたら、どちらを使うか選んでもらう。
     if(label!==was)write(named(config,id,label))
     if(renamedBoth(was,label,work?.label))setClashes([...draft?clashes:[],id+'/name'])
    }
    setChosenWork(id)
   }
   close();setNotice(str('Workbench.Settings.Applied'))
  }},
  askRemove:{run:({work,ask}:Methods)=>{if(work)ask('RemoveWork',{work:work.id,name:work.label})}},
  seeChanges:{run:({setStep,afterUpdate,reveal,children}:Methods)=>{setStep(1);reveal('Second');afterUpdate(()=>children.AiSections?.visit('changes'))}},
  askDiscard:{run:({changes,written,ask}:Methods)=>ask('DiscardDraft',{count:changes.length,input:written})},
  rebase:{note:'自分が変えた項目だけを、最新の値へ載せ直す。別の保存でも変わった項目は、どちらを使うか選んでもらう',run:({draft,before,changes,model,setBefore,setClashes,setBasis,setDraft,setProblem,afterUpdate,reveal,children,setStep}:Methods)=>{
   if(!draft)return
   const latest=model.ai.config,to=rebased(before,draft,latest)
   setBasis(model.ai.revision);setBefore(()=>latest);setClashes([...new Set([...changes.filter(x=>x.clash).map(x=>x.key),...to.clashes])]);setProblem(undefined);setDraft(()=>changesOf(latest,to.config).length?to.config:undefined);setStep(1)
   reveal('Second');afterUpdate(()=>children.AiSections?.visit('changes'))
  }},
  decide:{args:['text','boolean'],note:'両方が変えた項目に、自分の変更か最新の値のどちらを使うか',run:({config,clashes,model,setClashes,write,afterUpdate,reveal,children}:Methods,key:string,mine:boolean)=>{
   if(model.requests.length)return
   setClashes(clashes.filter(x=>x!==key));if(!mine)write(withLatest(config,model.ai.config,key))
   reveal('Second');afterUpdate(()=>children.AiSections?.visit('changes'))
  }},
  save:{note:'下書きを保存する。決めていない差か、選び残しがあれば、その分類を開いて示す。結果が分からない間は、もう一度頼まない',run:({setClashes,draft,basis,moved,changes,pending,model,execute,setDraft,setStash,setChecked,setChosenWork,setStep,setNotice,setProblem,afterUpdate,reveal,children}:Methods)=>{
   if(!draft||pending.length||!model.edit)return
   if(moved){setProblem(str('Workbench.Settings.NeedRebase'));return}
   if(changes.some(x=>x.clash)){setStep(1);setProblem(str('Workbench.Settings.NeedDecide'));reveal('Second');afterUpdate(()=>children.AiSections?.visit('changes'));return}
   const lack=lacking(draft)
   setChecked(true)
   if(lack){setChosenWork(lack.work);setStep(1);setProblem(str('Workbench.Settings.Lacking',{name:nameOf(draft,lack.work)}));reveal('Second');afterUpdate(()=>children.AiSections?.visit('choice'));return}
   const r=execute({do:'save',config:draft,revision:basis})
   if(r.status!=='Done'){setProblem(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);return}
   setDraft(undefined);setClashes([]);setStash([]);setChecked(false);setProblem(undefined);setNotice(r.text);reveal('Second');afterUpdate(()=>children.AiSections?.visit('effect'))
  }},
  inquire:{args:['text'],note:'結果が分からない保存を照会する。頼んだ内容が反映できていて、いまの下書きと同じなら下書きを閉じる。違う下書きは残す',run:({setClashes,draft,pending,execute,setDraft,setStash,setNotice,setProblem,afterUpdate,reveal,children}:Methods,id:string)=>{
   const sent=pending.find(x=>x.id===id)?.command,r=execute({do:'inquire',request:id})
   if(r.status==='Unknown'){setProblem(str('Workbench.Shared.StillUnsure'));return}
   setProblem(undefined);setNotice(r.text)
   if(r.status==='Done'&&sent?.do==='save'&&draft&&!changesOf(sent.config,draft).length){setDraft(undefined);setClashes([]);setStash([])}
   reveal('Second');afterUpdate(()=>children.AiSections?.visit(r.status==='Done'?'effect':'changes'))
  }},
  detachView:{note:'入力と確認は渡さない。保存していない分類も渡さない',run:({view,model,workId,detach}:Methods)=>detach([{key:'state',value:view},...view==='ai'&&model.ai.config.works.some(x=>x.id===workId)?[{key:'item',value:workId}]:[]])},
  update:{note:'取り直す。下書きと入力は残す',run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({view,narrow,step,children,display}:Methods)=>(view==='general'?children.General:view==='tools'?children.ToolSettings:view==='network'?children.Network:(narrow?!step:display==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 guards:{LeaveGuard:{when:({draft,written}:Scope)=>!!draft||written,ask:'LeaveWithDraft',args:({changes}:Scope)=>({count:changes.length})}},
 asking:{resets:['memoryId']},
 messages:{
  RemoveWork:{key:'K003',note:'作業分類を下書きから消す前',args:{work:'text',name:'text'},events:asked,
   confirm:({config,write,setChosenWork,setStep,reveal,afterUpdate,children}:Methods,{work}:Asked<'RemoveWork'>)=>{
    write({works:config.works.filter(x=>x.id!==work),picks:config.picks.filter(x=>x.work!==work)});setChosenWork('');setStep(1);reveal('Second');afterUpdate(()=>children.AiSections?.visit('changes'))
   },
   priority:'Normal',composition:confirm(
   str('Workbench.Settings.Remove.Title',{name:bind('args.name')}),
   str('Workbench.Settings.Remove.Loss'),str('Workbench.Settings.Remove'))},
  DiscardDraft:{key:'K004',note:'保存していない選択を、すべて破棄する前',args:{count:'number',input:'boolean'},events:asked,
   confirm:({setMode,setDraft,setClashes,setStash,setChecked,setProblem,setNotice,setStep,reveal,afterUpdate,children}:Methods)=>{
    setMode('none');setDraft(undefined);setClashes([]);setStash([]);setChecked(false);setProblem(undefined);setNotice(str('Workbench.Settings.Discarded'));setStep(1);reveal('Second');afterUpdate(()=>children.AiSections?.visit('choice'))
   },
   priority:'Normal',composition:discard(choose('args.input',str('Workbench.Settings.Discard.Both',{count:bind('args.count')}),str('Workbench.Settings.Discard.Loss',{count:bind('args.count')})))},
  DiscardInput:{key:'K002',note:'下書きに反映していない入力を残したまま、閉じるか、別の分類を選ぶ前。next は選ぼうとした先',args:{next:'text'},events:asked,
   confirm:({go}:Methods,{next}:Asked<'DiscardInput'>)=>go(next),
   priority:'Normal',composition:discard(str('Workbench.Settings.DiscardInput.Loss'))},
  LeaveWithDraft:{key:'K007',note:'保存していない選択か入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose',count:'number'},events:asked,priority:'Normal',composition:leave(choose(equals('args.count',0),str('Workbench.Settings.LeaveInputLoss'),str('Workbench.Settings.LeaveLoss',{count:bind('args.count')})))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),panel:{name:'SettingsView',value:bind('view')}},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   views:[when(ready,{part:'Views',of:'Tabs.Primary',props:{label:str('Workbench.Settings.View.Label'),options:views,value:bind('view'),onChange:event('changeView'),panel:'SettingsView'}})],
   actions:[frame('Tools',{...row,Gap:'L3'},[
    back,
    {group:[when(editable,button('AddWork',str('Workbench.Settings.Add'),event('begin','add'))),button('OpenJson',str('Workbench.Settings.Json'),event('begin','json'))],when:all(ready,equals('view','ai'),reading,not(equals('model.ai.state','Failure')))},
    refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,equals('view','ai'),not(equals('model.ai.state','Failure')),not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.Settings.List'),second:str('Workbench.Settings.Detail'),value:bind('display'),onChange:event('show')}})
   ])],
   children:[
    {group:[general,ai,when(all(equals('view','ai'),equals('model.ai.state','Failure')),state('AiFailure','Failure',str('Workbench.Settings.Ai.Failure'),str('Workbench.Settings.Ai.FailureAdvice'))),tools,network],when:ready},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
const idShape=/^[a-z0-9][a-z0-9._-]*$/
const unset=str('Workbench.Settings.Choice.Unset')
/** 役割と分類の、選んだ値。work が空なら既定値。 */
function pickOf(config:Config,role:RoleId,work:string){return config.picks.find(x=>x.role===role&&x.work===work)?.choice}
/** 一つの選択を入れ替えた設定。 */
function withPick(config:Config,role:RoleId,work:string,choice:Choice):Config{return {...config,picks:[...config.picks.filter(x=>x.role!==role||x.work!==work),{role,work,choice}]}}
function whole(x:Choice){return !!(x.provider&&x.model&&x.effort)}
function nameOf(config:Config,work:string):Str{const x=config.works.find(w=>w.id===work);return x?str('Workbench.Settings.Raw',{value:x.label}):base}
/** 選択を一行で表す。 */
function said(x:Choice):Str{return whole(x)?str('Workbench.Settings.Said',{provider:x.provider,model:x.model,effort:levelNames[x.effort]??x.effort}):unset}
/** 一覧に示す、短い表し方。継承していれば、そのことを添える。 */
function shortOf(config:Config,role:RoleId,work:string):Str{
 const own=pickOf(config,role,work),x=own??pickOf(config,role,'')
 const model=x?.model?str('Workbench.Settings.Raw',{value:x.model}):unset
 return own||!work?model:str('Workbench.Settings.Inheriting',{model})
}
function optionsOf(list:Scope['cards'][number]['models']):Scope['cards'][number]['models']{return [{id:'',label:unset},...list]}
function same(a:Choice|undefined,b:Choice|undefined){return a?.provider===b?.provider&&a?.model===b?.model&&a?.effort===b?.effort}
function changedIn(old:Config,to:Config,work:string){return roles.some(role=>!same(pickOf(old,role,work),pickOf(to,role,work)))||!!work&&old.works.find(x=>x.id===work)?.label!==to.works.find(x=>x.id===work)?.label}
/** 保存済みの値との差。既定値の変更には、継承している分類を添える。 */
function changesOf(old:Config,to:Config,clashes:readonly string[]=[]):Scope['changes']{
 const gone=str('Workbench.Settings.Gone')
 let out:Scope['changes']=[]
 for(const work of ['',...new Set([...old.works,...to.works].map(x=>x.id))]){
  const was=old.works.find(x=>x.id===work),now=to.works.find(x=>x.id===work),label=now?nameOf(to,work):nameOf(old,work)
  if(was?.label!==now?.label)out=[...out,{key:work+'/name',work,label:str('Workbench.Settings.ChangeWork',{name:label}),before:was?str('Workbench.Settings.Raw',{value:was.label}):gone,after:now?str('Workbench.Settings.Raw',{value:now.label}):gone,clash:clashes.includes(work+'/name')}]
  for(const role of roles){
   const a=pickOf(old,role,work),b=pickOf(to,role,work)
   if(same(a,b))continue
   const spread=work?'':to.works.filter(x=>old.works.some(y=>y.id===x.id)&&!pickOf(old,role,x.id)&&!pickOf(to,role,x.id)).map(x=>x.label).join('、')
   out=[...out,{key:work+'/'+role,work,label:str('Workbench.Settings.ChangeRole',{name:label,role:roleNames[role]}),before:a?said(a):work?inherits:unset,after:b?said(b):work&&!now?gone:work?inherits:unset,...(spread?{spread}:{}),clash:clashes.includes(work+'/'+role)}]
  }
 }
 return out
}
/** 分類の名前を、自分と別の保存の両方が、違う名前へ変えたか。 */
const renamedBoth=(was:string|undefined,mine:string,now?:string)=>mine!==was&&now!==was&&mine!==now
/** 分類の名前だけを変えた設定。 */
const named=(config:Config,id:string,label:string):Config=>({...config,works:config.works.map(x=>x.id===id?{...x,label}:x)})
/** 自分が変えた項目を、最新の選択へ載せ直す。両方が違う値へ変えた項目は、自分の値を残して clashes に入れる。 */
function rebased(before:Config,mine:Config,latest:Config):Readonly<{config:Config;clashes:readonly string[]}>{
 const label=(x:Config,id:string)=>x.works.find(w=>w.id===id)?.label
 let works:Config['works']=[],picks:Config['picks']=[],clashes:readonly string[]=[]
 for(const id of ['',...new Set([...latest.works,...mine.works,...before.works].map(x=>x.id))]){
  if(id){
   const [was,own,now]=[label(before,id),label(mine,id),label(latest,id)],
    // 片方が消した分類を、もう片方が変えていたら、どちらを使うか選んでもらう。
    cut=own===undefined&&now!==undefined&&changedIn(before,latest,id)||now===undefined&&own!==undefined&&changedIn(before,mine,id),
    clash=was!==undefined&&cut||own!==was&&now!==was&&own!==now,
    use=clash||own!==was?own:now
   if(clash)clashes=[...clashes,id+'/name']
   if(use===undefined)continue
   works=[...works,{id,label:use}]
  }
  for(const role of roles){
   const [was,own,now]=[pickOf(before,role,id),pickOf(mine,role,id),pickOf(latest,role,id)],use=same(own,was)?now:own
   if(!same(own,was)&&!same(now,was)&&!same(own,now)&&!clashes.includes(id+'/name'))clashes=[...clashes,id+'/'+role]
   if(use)picks=[...picks,{role,work:id,choice:use}]
  }
 }
 return {config:{works,picks},clashes}
}
/** 一つの差を、最新の値に戻す。分類そのものの差は、その分類の選択も戻す。 */
function withLatest(config:Config,latest:Config,key:string):Config{
 const at=key.lastIndexOf('/'),work=key.slice(0,at),part=key.slice(at+1),now=latest.works.find(x=>x.id===work)
 if(part==='name'){
  const works=!now?config.works.filter(x=>x.id!==work):config.works.some(x=>x.id===work)?config.works.map(x=>x.id===work?now:x):[...config.works,now]
  return {works,picks:[...config.picks.filter(x=>x.work!==work),...latest.picks.filter(x=>x.work===work)]}
 }
 return {...config,picks:[...config.picks.filter(x=>x.role!==part||x.work!==work),...latest.picks.filter(x=>x.role===part&&x.work===work)]}
}
const inherits=str('Workbench.Settings.Change.Inherit')
/** 選び残しのある、最初の選択。二つの役割の既定値は必ず要る。 */
function lacking(config:Config):Readonly<{role:RoleId;work:string}>|undefined{
 for(const role of roles){const x=pickOf(config,role,'');if(!x||!whole(x))return {role,work:''}}
 return config.picks.find(x=>!whole(x.choice))
}
/** 設定ファイルと同じ形の JSON。 */
function toJson(config:Config){
 const at=(role:RoleId,work:string)=>pickOf(config,role,work)
 return JSON.stringify({
  roleDefaults:Object.fromEntries(roles.flatMap(role=>{const x=at(role,'');return x?[[role,x]]:[]})),
  workTypes:Object.fromEntries(config.works.map(x=>[x.id,{label:x.label}])),
  overrides:Object.fromEntries(roles.map(role=>[role,Object.fromEntries(config.picks.filter(x=>x.role===role&&x.work).map(x=>[x.work,x.choice]))]))
 },null,2)
}
/** 候補にある組か。画面の下書きと同じく、後ろの項目は選び残しでもよい。選び残しは、保存の前に示す。 */
function chosen(catalog:readonly Provider[],provider:string,model:string,effort:string){
 if(!provider||!model)return !effort&&(!provider?!model:catalog.some(p=>p.id===provider))
 return catalog.some(p=>p.id===provider&&p.models.includes(model))&&(!effort||levels.some(l=>l===effort))
}
type Loose=Readonly<Record<string,unknown>>
/** 書かれた JSON を設定へ直す。使えないときは、確かめる所を返す。 */
function fromJson(source:string,catalog:readonly Provider[]):Readonly<{config?:Config;problem?:Str}>{
 const record=(x:unknown):x is Loose=>!!x&&typeof x==='object'&&!Array.isArray(x),
  only=(x:unknown,keys:readonly string[]):x is Loose=>record(x)&&Object.keys(x).every(k=>keys.includes(k)),
  wrong=(at:string)=>({problem:str('Workbench.Settings.Json.Problem',{at})}),
  choiceOf=(x:unknown):Choice|undefined=>{
   if(!only(x,['provider','model','effort']))return undefined
   const {provider,model,effort}=x
   return typeof provider==='string'&&typeof model==='string'&&typeof effort==='string'&&chosen(catalog,provider,model,effort)?{provider,model,effort}:undefined
  }
 let read:unknown
 try{read=JSON.parse(source)}catch{return {problem:str('Workbench.Settings.Json.Syntax')}}
 if(!only(read,['roleDefaults','workTypes','overrides']))return wrong('roleDefaults / workTypes / overrides')
 const {roleDefaults={},workTypes={},overrides={}}=read
 let works:Config['works']=[],picks:Config['picks']=[]
 if(!only(roleDefaults,roles))return wrong('roleDefaults')
 if(!record(workTypes))return wrong('workTypes')
 if(!only(overrides,roles))return wrong('overrides')
 for(const [id,x] of Object.entries(workTypes)){
  if(!idShape.test(id)||!only(x,['label'])||typeof x.label!=='string'||!x.label.trim())return wrong('workTypes.'+id)
  works=[...works,{id,label:x.label}]
 }
 for(const role of roles){
  if(roleDefaults[role]!==undefined){const choice=choiceOf(roleDefaults[role]);if(!choice)return wrong('roleDefaults.'+role);picks=[...picks,{role,work:'',choice}]}
  const own=overrides[role]??{}
  if(!only(own,works.map(x=>x.id)))return wrong('overrides.'+role)
  for(const [work,x] of Object.entries(own)){const choice=choiceOf(x);if(!choice)return wrong('overrides.'+role+'.'+work);picks=[...picks,{role,work,choice}]}
 }
 return {config:{works,picks}}
}
