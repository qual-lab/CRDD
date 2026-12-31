import {all,bind,choose,equals,event,messages,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {CreateIsolationMethods as Methods,CreateIsolationScope as Scope,Input,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000038'
import type {Repository} from '@ui/Workbench/screens/SCR-000030'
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
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[muted(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>{
 const {error,description,...rest}=props
 return {part:id+'Field',of:'FormField.Primary',props:{label,required,...(error===undefined?{}:{error}),...(description===undefined?{}:{description})},children:[{part:id,of,props:{label,...(required?{required:true}:{}),...rest}}]}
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
let issued=0
/** 要求ごとの番号。同じ内容の確認を続けて出しても、別の要求として扱う。 */
const newId=()=>'i'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const repositoryOf=({model,repositoryId}:Pick<Scope,'model'|'repositoryId'>)=>model.repositories.find(x=>x.id===repositoryId)
const blankOf=(at:Repository|undefined):Input=>({name:'',branch:at?.branches[0]?.name??'',base:'Head',commit:''})
export default {
 id:'SCR-000038',
 name:'CreateIsolation',
 types:{
  LeavePurpose:['Move','SignOut'],
  Base:['Head','Commit'],
  Input:{name:'text',branch:'text',base:'Base',commit:'text'},
  Written:['name','branch','commit'],
  Problems:{name:'str?',commit:'str?'},
  Choice:{id:'text',label:'text'}
 },
 properties:{
  model:{type:'RepositoryManagement.Model',note:'作業先の記録。対象のブランチ、表示名の重複、結果が分からない作成を読む'},
  repositoryId:{type:'text',note:'作業領域を加えるリポジトリの登録ID'},
  repository:{type:'RepositoryManagement.Repository?',get:({model,repositoryId}:Scope)=>repositoryOf({model,repositoryId})},
  input:{type:'Input',state:true,initial:(x:Pick<Scope,'model'|'repositoryId'>)=>blankOf(repositoryOf(x))},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'作れなかった理由'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  told:{type:'str?',state:true,note:'以前の依頼を照会した結果'},
  request:{type:'Message?',state:true},
  branches:{type:'Choice[]',get:({repository}:Scope)=>(repository?.branches??[]).map(x=>({id:x.name,label:x.name}))},
  head:{type:'text',note:'選んだブランチの先頭のコミット',get:({repository,input:x}:Scope)=>repository?.branches.find(b=>b.name===x.branch)?.head??''},
  version:{type:'text',note:'作る版のコミット',get:({input:x,head}:Scope)=>x.base==='Head'?head:x.commit.trim()},
  problems:{type:'Problems',get:({input:x,repository,checked}:Scope)=>problemsOf(x,repository,checked)},
  writable:{type:'boolean',note:'このリポジトリに書き込めるか',get:({model,repository}:Scope)=>model.edit&&repository?.right==='Write'},
  uncommitted:{type:'number',note:'いまある作業領域の、未確定の変更の数。引き継がないことを示す',get:({repository}:Scope)=>(repository?.spaces??[]).reduce((n,x)=>n+x.changes,0)},
  pending:{type:'RepositoryManagement.Request[]',note:'結果が分からない作成の依頼',get:({model,repositoryId}:Scope)=>model.requests.filter(x=>x.target==='create:'+repositoryId)},
  unsure:{type:'boolean',note:'作成の結果が分からないか。二重に作らないよう、確かめるまで作れない',get:({pending}:Scope)=>!!pending.length},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({input:x}:Scope)=>!!(x.name||x.commit)}
 },
 events:{
  execute:{args:['RepositoryManagement.Command'],returns:'RepositoryManagement.Outcome',note:'作成と、結果の照会の要求。作れたら created に作業領域IDを返す'},
  created:{args:['text'],note:'作った作業領域（登録ID/作業領域ID）。置く側は、この画面を閉じて、その行を選ぶ'},
  close:{note:'作らずに閉じる要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい。答えた時点では入力を消さない'}
 },
 methods:{
  fill:{args:['Written','text'],run:({input:x,setInput}:Methods,part:'name'|'branch'|'commit',value:string)=>setInput({...x,[part]:value})},
  chooseBase:{args:['text'],run:({input:x,setInput}:Methods,to:string)=>setInput({...x,base:to==='Commit'?'Commit':'Head'})},
  save:{run:({input:x,repository,repositoryId,version,unsure,writable,execute,created,setChecked,setFailure,setSent,setTold,afterUpdate,children}:Methods)=>{
   setChecked(true);setTold(undefined)
   const wrong=problemsOf(x,repository,true)
   if(unsure||!writable||wrong.name||wrong.commit||!version)return
   const r=execute({do:'createIsolation',repository:repositoryId,name:x.name.trim(),branch:x.branch,commit:version})
   if(r.status==='Done'&&r.created)created(repositoryId+'/'+r.created)
   else{setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown')afterUpdate(()=>children.Form?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの入力から出した依頼だけで閉じ、以前の依頼は結果だけを示して入力を残す',run:({execute,repositoryId,created,sent,setSent,setFailure,setTold,afterUpdate,children}:Methods,id:string)=>{
   const r=execute({do:'inquire',request:id})
   if(r.status==='Unknown'){setTold(str('Workbench.Shared.StillUnsure'));return}
   afterUpdate(()=>children.Form?.focus())
   if(id!==sent){setTold(r.text);return}
   setSent(undefined);setTold(undefined)
   if(r.status==='Done'&&r.created)created(repositoryId+'/'+r.created);else setFailure(r.text)
  }},
  unsaved:{public:true,returns:'boolean',note:'書きかけの入力があるか',run:({written}:Methods)=>written},
  requestClose:{public:true,note:'閉じる要求。書きかけの入力があれば、先に確かめる',run:({unsaved,close,setRequest}:Methods)=>{if(unsaved())setRequest({id:newId(),kind:'Workbench.CreateIsolation.Discard'});else close()}},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.CreateIsolation.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,close}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(request.kind==='Workbench.CreateIsolation.LeaveWithInput')decideLeave(request.args.turn,to.answer==='confirm')
   else if(to.answer==='confirm')close()
  }}
 },
 messages:{
  Discard:{key:'K001',note:'書きかけの入力を残したまま閉じる前',events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K003',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.CreateIsolation.LeaveLoss'))}
 },
 composition:{group:[
  frame('Form',{...stack,Gap:'L6'},[
   pair('Target',str('Workbench.Entity.Repository'),bind('repository.name')),
   unsettled(),
   when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
   field('NewName',str('Workbench.WorkspaceManagement.Rename.Name'),'TextField.Primary',{value:bind('input.name'),onChange:event('fill','name',raised()),invalid:present('problems.name'),error:bind('problems.name'),description:str('Workbench.CreateIsolation.Name.Note')},true),
   field('NewBranch',str('Workbench.CreateIsolation.Branch'),'Select.Primary',{value:bind('input.branch'),options:bind('branches'),onChange:event('fill','branch',raised())},true),
   field('NewBase',str('Workbench.CreateIsolation.Base'),'Select.Primary',{value:bind('input.base'),options:[{id:'Head',label:str('Workbench.CreateIsolation.Base.Head')},{id:'Commit',label:str('Workbench.CreateIsolation.Base.Commit')}],onChange:event('chooseBase',raised())}),
   when(equals('input.base','Commit'),field('NewCommit',str('Workbench.CreateIsolation.Commit'),'TextField.Primary',{value:bind('input.commit'),onChange:event('fill','commit',raised()),invalid:present('problems.commit'),error:bind('problems.commit')},true)),
   when(present('version'),pair('Version',str('Workbench.CreateIsolation.Version'),bind('version'))),
   muted('Uncommitted',choose(equals('uncommitted',0),str('Workbench.CreateIsolation.Uncommitted.None'),str('Workbench.CreateIsolation.Uncommitted',{count:bind('uncommitted')}))),
   muted('StayNote',str('Workbench.CreateIsolation.StayNote')),
   when(not('writable'),paragraph('Denied',str('Workbench.CreateIsolation.Denied'))),
   failure,
   frame('Acts',{...row,Justify:'End'},[button('Cancel',str('Standard.Action.Cancel'),event('requestClose')),button('Save',str('Workbench.CreateIsolation.Save'),event('save'),{disabled:choose('unsure',true,not('writable'))},'Primary')])
  ]),
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
/** 入力の誤り。all が真なら、空の欄も誤りとする。 */
function problemsOf(x:Input,at:Repository|undefined,all:boolean):Readonly<{name?:Str;commit?:Str}>{
 const text=x.name.trim(),commit=x.commit.trim(),lack=(name:Str)=>all?str('Workbench.Shared.Required',{name}):undefined,
  ofName=!text?lack(str('Workbench.WorkspaceManagement.Rename.Name')):text.length>128?str('Workbench.WorkspaceManagement.Name.Long'):at?.spaces.some(s=>s.name===text)?str('Workbench.WorkspaceManagement.Name.Used'):undefined,
  ofCommit=x.base==='Head'?undefined:!commit?lack(str('Workbench.CreateIsolation.Commit')):/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)?undefined:str('Workbench.CreateIsolation.Commit.Wrong')
 return {...(ofName?{name:ofName}:{}),...(ofCommit?{commit:ofCommit}:{})}
}
