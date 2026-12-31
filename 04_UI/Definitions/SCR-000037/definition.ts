import {all,bind,choose,equals,event,messages,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Input,LeavePurpose,Message,MessageAnswer,RegisterRepositoryMethods as Methods,RegisterRepositoryScope as Scope} from '@ui/Workbench/screens/SCR-000037'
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
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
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
const newId=()=>'g'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const blank:Input={id:'',name:'',path:''}
const input=(id:string,label:Str,key:keyof Input,props:Box={}):Placed=>field(id,label,'TextField.Primary',{value:bind('input.'+key),onChange:event('fill',key,raised()),invalid:present('problems.'+key),error:bind('problems.'+key),...props},true)
export default {
 id:'SCR-000037',
 name:'RegisterRepository',
 types:{
  LeavePurpose:['Move','SignOut'],
  Input:{id:'text',name:'text',path:'text'},
  InputPart:Object.keys(blank) as (keyof Input)[],
  Problems:{id:'str?',name:'str?',path:'str?'}
 },
 properties:{
  model:{type:'RepositoryManagement.Model',note:'作業先の記録。登録済みとの重複と、結果が分からない登録を読む'},
  input:{type:'Input',state:true,initial:()=>blank},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  inspected:{type:'RepositoryManagement.Inspection?',state:true,note:'場所を確かめた結果'},
  failure:{type:'str?',state:true,note:'登録できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  told:{type:'str?',state:true,note:'以前の依頼を照会した結果'},
  request:{type:'Message?',state:true},
  problems:{type:'Problems',note:'入力の誤り。形と重複は入力の間に、空の欄は登録しようとした後に示す',get:({input:x,model,checked}:Scope)=>problemsOf(x,model.repositories,checked)},
  place:{type:'RepositoryManagement.Inspection?',note:'いまのパスについて、読み取れた結果',get:({inspected,input:x}:Scope)=>inspected&&!inspected.reason&&inspected.path===x.path.trim()?inspected:undefined},
  unreadable:{type:'text?',note:'いまのパスを読み取れなかった理由',get:({inspected,input:x}:Scope)=>inspected?.path===x.path.trim()?inspected.reason:undefined},
  pending:{type:'RepositoryManagement.Request[]',note:'結果が分からない登録の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='register')},
  unsure:{type:'boolean',note:'登録の結果が分からないか。二重に登録しないよう、確かめるまで登録できない',get:({pending}:Scope)=>!!pending.length},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({input:x}:Scope)=>!!(x.id||x.name||x.path)}
 },
 events:{
  inspect:{args:['text'],returns:'RepositoryManagement.Inspection',note:'サーバー上の場所を読み取る要求。何も変えない'},
  execute:{args:['RepositoryManagement.Command'],returns:'RepositoryManagement.Outcome',note:'登録と、結果の照会の要求。登録できたら created に登録IDを返す'},
  created:{args:['text'],note:'登録したリポジトリの登録ID。置く側は、この画面を閉じて、その行を選ぶ'},
  close:{note:'登録せずに閉じる要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい。答えた時点では入力を消さない'}
 },
 methods:{
  fill:{args:['InputPart','text'],run:({input:x,setInput}:Methods,part:keyof Input,value:string)=>setInput({...x,[part]:value})},
  check:{note:'場所を読み取る。形の誤りと重複があれば、読み取らない',run:({input:x,problems,setInspected,inspect,setFailure}:Methods)=>{
   setFailure(undefined)
   if(x.path.trim()&&!problems.path)setInspected(inspect(x.path.trim()))
  }},
  save:{run:({input:x,model,place,unsure,execute,created,setChecked,setFailure,setSent,setTold,afterUpdate,children}:Methods)=>{
   setChecked(true);setTold(undefined)
   if(unsure||!place||faulty(problemsOf(x,model.repositories,true)))return
   const r=execute({do:'register',id:x.id.trim(),name:x.name.trim(),path:x.path.trim()})
   if(r.status==='Done'&&r.created)created(r.created)
   else{setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown')afterUpdate(()=>children.Form?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの入力から出した依頼だけで閉じ、以前の依頼は結果だけを示して入力を残す',run:({execute,created,sent,setSent,setFailure,setTold,afterUpdate,children}:Methods,id:string)=>{
   const r=execute({do:'inquire',request:id})
   if(r.status==='Unknown'){setTold(str('Workbench.Shared.StillUnsure'));return}
   afterUpdate(()=>children.Form?.focus())
   if(id!==sent){setTold(r.text);return}
   setSent(undefined);setTold(undefined)
   if(r.status==='Done'&&r.created)created(r.created);else setFailure(r.text)
  }},
  unsaved:{public:true,returns:'boolean',note:'書きかけの入力があるか',run:({written}:Methods)=>written},
  requestClose:{public:true,note:'閉じる要求。書きかけの入力があれば、先に確かめる',run:({unsaved,close,setRequest}:Methods)=>{if(unsaved())setRequest({id:newId(),kind:'Workbench.RegisterRepository.Discard'});else close()}},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.RegisterRepository.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,close}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(request.kind==='Workbench.RegisterRepository.LeaveWithInput')decideLeave(request.args.turn,to.answer==='confirm')
   else if(to.answer==='confirm')close()
  }}
 },
 messages:{
  Discard:{key:'K001',note:'書きかけの入力を残したまま閉じる前',events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K003',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.RegisterRepository.LeaveLoss'))}
 },
 composition:{group:[
  frame('Form',{...stack,Gap:'L6'},[
   muted('Note',str('Workbench.RegisterRepository.Note')),
   unsettled(),
   when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
   input('NewPath',str('Workbench.RepositoryManagement.Path'),'path',{placeholder:'/srv/git/atlas'}),
   frame('CheckActs',row,[button('Check',str('Workbench.RegisterRepository.Check'),event('check'),{disabled:not(present('input.path'))})]),
   when(present('unreadable'),text('Unread','BodyMedium',bind('unreadable'),{role:'Alert'})),
   when(present('place'),{part:'Found',of:'Container.Card',children:[frame('FoundBody',{Gap:'L4',WidthMode:'Fill'},[
    muted('FoundTitle',str('Workbench.RegisterRepository.Found')),
    pair('FoundOrigin',str('Workbench.RepositoryManagement.Origin'),choose(present('place.origin'),bind('place.origin'),str('Standard.State.Unset'))),
    pairs('FoundPairs',pair('FoundBranch',str('Workbench.WorkspaceManagement.Branch'),bind('place.branch')),pair('FoundHead',str('Workbench.WorkspaceManagement.Head'),bind('place.head')))
   ],{role:'Status'})]}),
   input('NewId',str('Workbench.RepositoryManagement.Id'),'id',{description:str('Workbench.RegisterRepository.Id.Note')}),
   input('NewName',str('Workbench.RepositoryManagement.Name'),'name'),
   muted('RightNote',str('Workbench.RegisterRepository.RightNote')),
   when(not(present('place')),muted('CheckFirst',str('Workbench.RegisterRepository.CheckFirst'))),
   failure,
   frame('Acts',{...row,Justify:'End'},[button('Cancel',str('Standard.Action.Cancel'),event('requestClose')),button('Save',str('Workbench.RegisterRepository.Save'),event('save'),{disabled:choose('unsure',true,not(present('place')))},'Primary')])
  ]),
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
/** 入力の誤り。all が真なら、空の欄も誤りとする。 */
function problemsOf(x:Input,known:readonly Repository[],all:boolean):Readonly<{id?:Str;name?:Str;path?:Str}>{
 const id=x.id.trim(),path=x.path.trim(),lack=(name:Str)=>all?str('Workbench.Shared.Required',{name}):undefined,
  ofId=!id?lack(str('Workbench.RepositoryManagement.Id')):!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id)?str('Workbench.RegisterRepository.Id.Wrong'):known.some(r=>r.id===id)?str('Workbench.RegisterRepository.Id.Used'):undefined,
  ofPath=!path?lack(str('Workbench.RepositoryManagement.Path')):!path.startsWith('/')||path.split('/').includes('..')?str('Workbench.RegisterRepository.Path.Wrong'):known.some(r=>r.path===path)?str('Workbench.RegisterRepository.Path.Used'):undefined,
  ofName=x.name.trim()?undefined:lack(str('Workbench.RepositoryManagement.Name'))
 return {...(ofId?{id:ofId}:{}),...(ofName?{name:ofName}:{}),...(ofPath?{path:ofPath}:{})}
}
function faulty(x:Readonly<{id?:Str;name?:Str;path?:Str}>){return !!(x.id||x.name||x.path)}
