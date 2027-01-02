import {all,any,bind,choose,equals,event,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {SwitchSubmoduleRevisionMethods as Methods,SwitchSubmoduleRevisionScope as Scope} from '@ui/Workbench/screens/SCR-000041'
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
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>{
 const {error,description,...rest}=props
 return {part:id+'Field',of:'FormField.Primary',props:{label,required,...(error===undefined?{}:{error}),...(description===undefined?{}:{description})},children:[{part:id,of,props:{label,...(required?{required:true}:{}),...rest}}]}
}
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const requests=(id:string,of:string,inquire:string,more:readonly Placed[]=[]):Placed=>({...frame(id,stack,[
 {part:id+'Item',of:'Container.Card',each:{of:bind(of),as:'q',key:bind('q.id')},children:[frame(id+'Body',line,[
  frame(id+'Words',{Gap:'L1'},[text(id+'Title','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),secondary(id+'Note',str('Workbench.Shared.PendingNote',{id:bind('q.id')}))]),
  button(inquire,str('Workbench.Shared.Inquire'),event('inquire',bind('q.id')))
 ])]},...more
],{role:'Status'}),when:not(equals(of+'.length',0))})
const unsettled=(more:readonly Placed[]=[]):Placed=>requests('Pending','pending','Inquire',more)
const versionCard=(id:string,label:Str,value:ReturnType<typeof bind>|ReturnType<typeof choose>)=>({part:id,of:'Container.Card',children:[pair(id+'Pair',label,value)]})
export default {
 id:'SCR-000041',
 name:'SwitchSubmoduleRevision',
 types:{
  By:['Tag','Branch','Commit'],
  Option:{id:'text',label:'text'}
 },
 properties:{
  model:{type:'SourceControl.Model',note:'ソース管理の対象。子の版と、結果が分からない切替を読む'},
  childName:{type:'text',note:'版を切り替える子の名前'},
  narrow:{type:'boolean',default:false},
  by:{type:'By',state:true,default:'Tag',note:'候補の選び方'},
  chosen:{type:'text',state:true,default:'',note:'選んだタグかブランチの名前。空なら、いまの版か先頭の候補'},
  commit:{type:'text',state:true,default:'',note:'書いたコミットのID'},
  checked:{type:'boolean',state:true,default:false,note:'IDの誤りを示すか'},
  told:{type:'str?',state:true,note:'候補の取得の結果'},
  failure:{type:'str?',state:true,note:'切り替えられなかった理由'},
  child:{type:'SourceControl.Child?',get:({model,childName}:Scope)=>model.subs.find(x=>x.name===childName)},
  candidates:{type:'SourceControl.ChildVersion[]',get:({child,by}:Scope)=>(by==='Tag'?child?.versions:by==='Branch'?child?.branches:undefined)??[]},
  untaken:{type:'boolean',note:'ブランチの候補を、まだ取得していないか。取得して0件だったことと分ける',get:({child,by}:Scope)=>by==='Branch'&&!!child&&!child.branches},
  options:{type:'Option[]',get:({candidates}:Scope)=>candidates.map(x=>({id:x.tag,label:x.tag+'　'+x.id}))},
  picked:{type:'SourceControl.ChildVersion?',get:({candidates,chosen,child}:Scope)=>candidates.find(x=>x.tag===chosen)??candidates.find(x=>x.id===child?.head)??candidates[0]},
  wrong:{type:'str?',get:({by,commit,checked}:Scope)=>by==='Commit'&&(commit||checked)&&!whole(commit)?str('Workbench.SwitchSubmoduleRevision.Commit.Wrong'):undefined},
  pickedTag:{type:'text',get:({picked}:Scope)=>picked?.tag??''},
  version:{type:'text',note:'切り替える版。決まっていなければ空',get:({by,commit,picked}:Scope)=>by==='Commit'?whole(commit)?commit.trim():'':picked?.id??''},
  barrier:{type:'str?',note:'切り替えられない理由',get:({model,child}:Scope)=>!model.edit?str('Workbench.Shared.ReadOnly'):!child?undefined:child.missing?str('Workbench.SwitchSubmoduleRevision.Missing'):child.dirty?str('Workbench.SwitchSubmoduleRevision.Dirty'):child.unsent?str('Workbench.SwitchSubmoduleRevision.Unsent',{count:child.unsent}):undefined},
  pending:{type:'SourceControl.Request[]',get:({model,childName}:Scope)=>model.requests.filter(x=>x.target==='child:'+childName)},
  able:{type:'boolean',get:({model,child,version,barrier,pending}:Scope)=>model.edit&&!!child&&!!version&&version!==child.head&&!barrier&&!pending.length}
 },
 events:{
  operate:{args:['SourceControl.Operation'],returns:'SourceControl.Outcome',note:'候補の取得・切替・結果の照会の要求。答え方は、ソース管理（SCR-000021）と同じ'},
  switched:{args:['text','text'],note:'版を切り替えた子の名前と、結果の文。置く側は、この画面を閉じて、その子を選ぶ'},
  close:{note:'切り替えずに閉じる要求'}
 },
 methods:{
  chooseBy:{args:['text'],run:({setBy,setChosen,setFailure}:Methods,to:string)=>{setBy(to==='Branch'?'Branch':to==='Commit'?'Commit':'Tag');setChosen('');setFailure(undefined)}},
  choose:{args:['text'],run:({setChosen,setFailure}:Methods,id:string)=>{setChosen(id);setFailure(undefined)}},
  write:{args:['text'],run:({setCommit}:Methods,value:string)=>setCommit(value)},
  fetchCandidates:{note:'取得元の候補を加える。子の現在の版は変えない',run:({model,childName,pending,operate,setTold,setFailure}:Methods)=>{
   if(!model.edit||pending.length)return
   const r=operate({do:'fetchChild',name:childName})
   if(r.status==='Done'){setTold(r.text);setFailure(undefined)}else{setTold(undefined);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text)}
  }},
  run:{run:({model,childName,version,able,operate,switched,setChecked,setFailure,afterUpdate,children}:Methods)=>{
   setChecked(true)
   if(!able)return
   const r=operate({do:'switchChild',name:childName,version,revision:model.revision})
   if(r.status==='Done')switched(childName,r.text)
   else{setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);afterUpdate(()=>children.Form?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。版の切替が済んでいたときだけ閉じ、候補の取得は結果だけを示す',run:({childName,pending,operate,switched,setTold,setFailure,afterUpdate,children}:Methods,id:string)=>{
   const mine=pending.find(x=>x.id===id)?.command,r=operate({do:'inquire',request:id})
   if(r.status==='Done'&&mine?.do==='switchChild'){switched(childName,r.text);return}
   if(r.status==='Refused'){setTold(undefined);setFailure(r.text)}
   else{setFailure(undefined);setTold(r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text)}
   if(r.status!=='Unknown')afterUpdate(()=>children.Form?.focus())
  }},
  requestClose:{public:true,note:'閉じる要求。控えるほどの入力を持たないため、すぐに閉じる',run:({close}:Methods)=>close()}
 },
 composition:frame('Form',{...stack,Gap:'L6'},[
  pair('Target',str('Workbench.SwitchSubmoduleRevision.Child'),bind('childName')),
  unsettled(),
  {part:'Versions',of:'Frame.Primary',when:present('child'),appearance:{Container:choose('narrow',{WidthMode:'Fill',Gap:'L4'},{WidthMode:'Fill',Direction:'Horizontal',Gap:'L4'})},children:[
   versionCard('Recorded',str('Workbench.SwitchSubmoduleRevision.Recorded'),bind('child.record')),
   versionCard('Present',str('Workbench.SwitchSubmoduleRevision.Present'),choose(present('child.head'),bind('child.head'),str('Workbench.SwitchSubmoduleRevision.NotExpanded'))),
   versionCard('Next',str('Workbench.SwitchSubmoduleRevision.Next'),choose(present('version'),bind('version'),str('Workbench.SwitchSubmoduleRevision.Undecided')))
  ]},
  field('By',str('Workbench.SwitchSubmoduleRevision.By'),'Select.Primary',{value:bind('by'),options:[{id:'Tag',label:str('Workbench.SwitchSubmoduleRevision.By.Tag')},{id:'Branch',label:str('Workbench.SwitchSubmoduleRevision.By.Branch')},{id:'Commit',label:str('Workbench.SwitchSubmoduleRevision.By.Commit')}],onChange:event('chooseBy',raised())}),
  when(any(equals('by','Tag'),equals('by','Branch')),{group:[
   when(present('options'),field('Candidate',str('Workbench.SwitchSubmoduleRevision.Candidate'),'Select.Primary',{value:bind('pickedTag'),options:bind('options'),onChange:event('choose',raised())})),
   when(not(present('options')),secondary('NoCandidates',choose('untaken',str('Workbench.SwitchSubmoduleRevision.Untaken'),str('Workbench.SwitchSubmoduleRevision.NoCandidates'))))
  ]}),
  when(equals('by','Commit'),field('CommitId',str('Workbench.SwitchSubmoduleRevision.By.Commit'),'TextField.Primary',{value:bind('commit'),onChange:event('write',raised()),invalid:present('wrong'),error:bind('wrong')},true)),
  frame('FetchActs',row,[button('FetchCandidates',str('Workbench.SwitchSubmoduleRevision.Fetch'),event('fetchCandidates'),{disabled:any(not('model.edit'),present('pending'))}),when(present('told'),{...text('Told','BodyMedium',bind('told'),{role:'Status'})})]),
  secondary('FetchNote',str('Workbench.SwitchSubmoduleRevision.Fetch.Note')),
  when(present('barrier'),paragraph('Barrier',bind('barrier'))),
  secondary('ParentNote',str('Workbench.SwitchSubmoduleRevision.ParentNote')),
  when(all('model.edit',present('child'),not(present('barrier')),not(present('pending')),not('able')),secondary('NotAble',choose(present('version'),str('Workbench.SwitchSubmoduleRevision.Same'),str('Workbench.SwitchSubmoduleRevision.Unchosen')))),
  failure,
  frame('Acts',{...row,Justify:'End'},[button('Close',str('Standard.Action.Close'),event('close')),button('Run',str('Workbench.SwitchSubmoduleRevision.Run'),event('run'),{disabled:not('able')},'Primary')])
 ])
} satisfies ScreenDefinition
/** コミットの完全なIDか。 */
function whole(x:string){return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(x.trim())}
