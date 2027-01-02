import {all,any,bind,choose,equals,event,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {MergeWorkspacesMethods as Methods,MergeWorkspacesScope as Scope} from '@ui/Workbench/screens/SCR-000039'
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
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const badge=(id:string,label:Value,tone:Value,variant='Dot'):Placed=>({part:id,of:'Badge.'+variant,props:{tone},children:[words(label)]})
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
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const requests=(id:string,of:string,inquire:string,more:readonly Placed[]=[]):Placed=>({...frame(id,stack,[
 {part:id+'Item',of:'Container.Card',each:{of:bind(of),as:'q',key:bind('q.id')},children:[frame(id+'Body',line,[
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
  button(inquire,str('Workbench.Shared.Inquire'),event('inquire',bind('q.id')))
 ])]},...more
],{role:'Status'}),when:not(equals(of+'.length',0))})
const unsettled=(more:readonly Placed[]=[]):Placed=>requests('Pending','pending','Inquire',more)
type Start=Pick<Scope,'model'|'repositoryId'|'workspaceId'>
const spacesOf=({model,repositoryId}:Pick<Scope,'model'|'repositoryId'>)=>model.repositories.find(x=>x.id===repositoryId)?.spaces.filter(x=>x.state==='Ready')??[]
/** 最初の方向。いまの使用先から、リポジトリ本体へ取り込む。使用先が本体なら、ほかの作業領域から取り込む。 */
const firstOf=(x:Start)=>{const list=spacesOf(x),direct=list.find(s=>s.kind==='Direct')?.id??'',other=list.find(s=>s.kind!=='Direct')?.id??'';return x.workspaceId===direct?{from:other,to:direct}:{from:x.workspaceId,to:direct}}
const side=(id:'From'|'To',label:Str,of:'from'|'to',note:Str):Placed=>({part:id,of:'Container.Card',children:[frame(id+'Body',{Gap:'L4',WidthMode:'Fill'},[
 strong(id+'Title',label),
 field(id+'Space',str('Workbench.Entity.Workspace'),'Select.Primary',{value:bind('way.'+of),options:bind('options'),onChange:event('choose',of,raised()),disabled:present('pending')}),
 {...pairs(id+'Pairs',pair(id+'Branch',str('Workbench.WorkspaceManagement.Branch'),bind(of+'Space.branch')),pair(id+'Head',str('Workbench.WorkspaceManagement.Head'),bind(of+'Space.head')),pair(id+'Changes',str('Workbench.WorkspaceManagement.Changes'),str('Workbench.WorkspaceManagement.Count',{count:bind(of+'Space.changes')}))),when:present(of+'Space')},
 when(not(equals(of+'Space.changes',0)),secondary(id+'Note',note))
])]})
const settled=present('settled'),closed:Value=event('close')
export default {
 id:'SCR-000039',
 name:'MergeWorkspaces',
 types:{
  Way:{from:'text',to:'text'},
  Side:['from','to'],
  Option:{id:'text',label:'str'},
  Taken:{id:'text',title:'text'},
  // 双方の版と、取り込むもの。求められなければ reason だけを返す。
  Comparison:{from:'text',to:'text',fromHead:'text',toHead:'text',commits:'Taken[]',files:'number',reason:'text?'},
  Settled:{to:'text',conflicted:'boolean',text:'text'}
 },
 properties:{
  model:{type:'RepositoryManagement.Model',note:'作業先の記録。作業領域のブランチ・確定版・未確定の変更の数を読む'},
  repositoryId:{type:'text',note:'使用中のリポジトリの登録ID'},
  workspaceId:{type:'text',note:'使用中の作業領域のID'},
  requests:{type:'SourceControl.Request[]',note:'結果が分からない依頼。ソース管理の対象が持つものを渡す'},
  narrow:{type:'boolean',default:false},
  way:{type:'Way',state:true,initial:({model,repositoryId,workspaceId}:Start)=>firstOf({model,repositoryId,workspaceId}),note:'取り込み元と取り込み先'},
  compared:{type:'Comparison?',state:true,note:'照合の結果'},
  failure:{type:'str?',state:true,note:'取り込めなかった理由'},
  told:{type:'str?',state:true,note:'照会しても結果が分からないとき、または受け付けただけのときの文'},
  settled:{type:'Settled?',state:true,note:'取り込みの結果'},
  spaces:{type:'RepositoryManagement.Space[]',get:({model,repositoryId}:Scope)=>spacesOf({model,repositoryId})},
  options:{type:'Option[]',get:({spaces}:Scope)=>spaces.map(x=>({id:x.id,label:str('Workbench.MergeWorkspaces.Option',{name:x.name,kind:x.kind})}))},
  fromSpace:{type:'RepositoryManagement.Space?',get:({spaces,way}:Scope)=>spaces.find(x=>x.id===way.from)},
  toSpace:{type:'RepositoryManagement.Space?',get:({spaces,way}:Scope)=>spaces.find(x=>x.id===way.to)},
  comparison:{type:'Comparison?',note:'いまの選択と版に対する、照合の結果。選び直すか、版が動いたら使わない',get:({compared,fromSpace,toSpace}:Scope)=>compared&&!compared.reason&&compared.from===fromSpace?.id&&compared.to===toSpace?.id&&compared.fromHead===fromSpace.head&&compared.toHead===toSpace.head?compared:undefined},
  taken:{type:'Taken[]',get:({comparison}:Scope)=>comparison?.commits??[]},
  same:{type:'boolean',get:({way}:Scope)=>way.from===way.to},
  busy:{type:'boolean',note:'取り込み先に、未確定の変更があるか',get:({toSpace}:Scope)=>!!toSpace?.changes},
  pending:{type:'SourceControl.Request[]',get:({requests}:Scope)=>requests.filter(x=>x.target==='merge')},
  writable:{type:'boolean',note:'使用中のリポジトリに書き込めるか',get:({model,repositoryId}:Scope)=>model.edit&&model.repositories.find(x=>x.id===repositoryId)?.right==='Write'},
  able:{type:'boolean',note:'取り込みを求められるか',get:({comparison,busy,pending,writable}:Scope)=>writable&&!!comparison?.commits.length&&!busy&&!pending.length},
  barrier:{type:'str?',note:'取り込めない理由。前の依頼の結果待ちは、上の知らせで示す',get:({writable,comparison,busy,pending,same}:Scope)=>!writable?str('Workbench.Shared.ReadOnly'):pending.length||same?undefined:busy?str('Workbench.MergeWorkspaces.Busy'):comparison?undefined:str('Workbench.MergeWorkspaces.CheckFirst')}
 },
 events:{
  compare:{args:['text','text'],returns:'Comparison',note:'取り込み元と先の確定版を照合する要求。何も変えない'},
  operate:{args:['SourceControl.Operation'],returns:'SourceControl.Outcome',note:'取り込みと、結果の照会の要求。答え方は、ソース管理（SCR-000021）と同じ。照合した版が動いていれば断る'},
  openDestination:{args:['text'],note:'取り込み先の作業領域の、変更を開く要求。使用先と違えば、置く側が使用先を替える'},
  reread:{returns:'boolean',note:'作業領域の版を取り直す要求。取り直せたら true'},
  close:{note:'閉じる要求'}
 },
 methods:{
  choose:{args:['Side','text'],run:({way,pending,setWay,setCompared,setFailure}:Methods,part:'from'|'to',id:string)=>{if(pending.length)return;setWay({...way,[part]:id});setCompared(undefined);setFailure(undefined)}},
  renew:{note:'作業領域の版を取り直す。選んだ方向は保ち、前の照合の結果は使わない',run:({reread,setCompared,setFailure,setTold}:Methods)=>{const ok=reread();setCompared(undefined);setFailure(ok?undefined:str('Workbench.Shared.RefreshFailed'));setTold(ok?str('Workbench.Shared.Refreshed'):undefined)}},
  swap:{note:'方向を反対にする',run:({way,pending,setWay,setCompared,setFailure}:Methods)=>{if(pending.length)return;setWay({from:way.to,to:way.from});setCompared(undefined);setFailure(undefined)}},
  check:{note:'照合した版が、いま示している版と違えば、結果を使わない',run:({way,same,fromSpace,toSpace,compare,setCompared,setFailure}:Methods)=>{
   if(same)return
   const r=compare(way.from,way.to)
   setCompared(r);setFailure(r.reason??(r.fromHead!==fromSpace?.head||r.toHead!==toSpace?.head?str('Workbench.MergeWorkspaces.Moved'):undefined))
  }},
  run:{run:({comparison:x,able,operate,setFailure,setTold,setSettled,setCompared,afterUpdate,children}:Methods)=>{
   if(!x||!able)return
   const r=operate({do:'merge',from:x.from,to:x.to,fromHead:x.fromHead,toHead:x.toHead})
   setFailure(undefined);setTold(undefined)
   if(r.status==='Done'||r.status==='Conflicted')setSettled({to:x.to,conflicted:r.status==='Conflicted',text:r.text})
   else if(r.status==='Accepted'){setCompared(undefined);setTold(r.text)}
   else{setCompared(undefined);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text)}
   afterUpdate(()=>children.Form?.focus())
  }},
  inquire:{args:['text'],note:'結果が分からない取り込みを照会する。結果は、頼んだときの取り込み先について示す',run:({operate,pending,setSettled,setFailure,setTold,afterUpdate,children}:Methods,id:string)=>{
   const mine=pending.find(x=>x.id===id)?.command,r=operate({do:'inquire',request:id})
   if(r.status==='Unknown'||r.status==='Accepted'){setFailure(undefined);setTold(r.status==='Accepted'?r.text:str('Workbench.Shared.StillUnsure'));return}
   setTold(undefined)
   if(r.status==='Refused'){setFailure(r.text);afterUpdate(()=>children.Form?.focus());return}
   setFailure(undefined)
   if(mine?.do==='merge')setSettled({to:mine.to,conflicted:r.status==='Conflicted',text:r.text})
   afterUpdate(()=>children.Form?.focus())
  }},
  requestClose:{public:true,note:'閉じる要求。書きかけの入力を持たないため、すぐに閉じる',run:({close}:Methods)=>close()}
 },
 composition:frame('Form',{...stack,Gap:'L6'},[
  unsettled(),
  when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
  {group:[
   {part:'Sides',of:'Frame.Primary',appearance:{Container:choose('narrow',{WidthMode:'Fill',Gap:'L4'},{WidthMode:'Fill',Direction:'Horizontal',Align:'Center',Gap:'L4'})},children:[
    side('From',str('Workbench.MergeWorkspaces.From'),'from',str('Workbench.MergeWorkspaces.From.Note')),
    button('Swap',str('Workbench.MergeWorkspaces.Swap'),event('swap'),{disabled:present('pending')}),
    side('To',str('Workbench.MergeWorkspaces.To'),'to',str('Workbench.MergeWorkspaces.To.Note'))
   ]},
   when(all(present('fromSpace'),present('toSpace'),not('same')),paragraph('Direction',str('Workbench.MergeWorkspaces.Direction',{from:bind('fromSpace.branch'),to:bind('toSpace.branch')}))),
   when(bind('same'),text('SameSpace','BodyMedium',str('Workbench.MergeWorkspaces.Same'),{role:'Alert'})),
   frame('CheckActs',row,[button('Check',str('Workbench.MergeWorkspaces.Check'),event('check'),{disabled:any('same',present('pending'))}),button('Renew',str('Workbench.MergeWorkspaces.Renew'),event('renew'))]),
   {...frame('Compared',{...stack},[
    secondary('ComparedNote',str('Workbench.MergeWorkspaces.Compared',{commits:bind('taken.length'),files:bind('comparison.files')})),
    listOf('Taken',str('Workbench.MergeWorkspaces.Taken'),'taken',str('Workbench.MergeWorkspaces.Nothing'),{title:bind('x.title'),supporting:bind('x.id')})
   ],{role:'Status'}),when:present('comparison')}
  ],when:not(settled)},
  {...frame('Settled',{...stack,Gap:'L4'},[
   badge('SettledState',choose('settled.conflicted',str('Workbench.MergeWorkspaces.Conflicted'),str('Workbench.MergeWorkspaces.Merged')),choose('settled.conflicted','Warning','Success')),
   paragraph('SettledText',bind('settled.text')),
   when(bind('settled.conflicted'),secondary('SettledNote',str('Workbench.MergeWorkspaces.Conflicted.Note')))
  ],{role:'Status'}),when:settled},
  when(all(not(settled),present('barrier')),secondary('Barrier',bind('barrier'))),
  when(present('failure'),text('Failure','BodyMedium',bind('failure'),{role:'Alert'})),
  frame('Acts',{...row,Justify:'End'},[
   button('Close',str('Standard.Action.Close'),closed),
   when(settled,button('OpenDestination',str('Workbench.MergeWorkspaces.Open'),event('openDestination',bind('settled.to')),undefined,'Primary')),
   when(not(settled),button('Run',str('Workbench.MergeWorkspaces.Run'),event('run'),{disabled:not('able')},'Primary'))
  ])
 ])
} satisfies ScreenDefinition
