import {all,any,bind,choose,equals,event,messages,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {AddSubmoduleMethods as Methods,AddSubmoduleScope as Scope,Input,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000040'
import type {Child} from '@ui/Workbench/screens/SCR-000021'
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
const newId=()=>'a'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const blank:Input={name:'',path:'',url:'',branch:''}
const input=(id:string,label:Str,key:keyof Input,props:Box={},required=true):Placed=>field(id,label,'TextField.Primary',{value:bind('input.'+key),onChange:event('fill',key,raised()),invalid:present('problems.'+key),error:bind('problems.'+key),...props},required)
export default {
 id:'SCR-000040',
 name:'AddSubmodule',
 types:{
  LeavePurpose:['Move','SignOut'],
  Input:{name:'text',path:'text',url:'text',branch:'text'},
  InputPart:Object.keys(blank) as (keyof Input)[],
  Problems:{name:'str?',path:'str?',url:'str?',branch:'str?'}
 },
 properties:{
  model:{type:'SourceControl.Model',note:'ソース管理の対象。いまの子との重複と、結果が分からない追加を読む'},
  input:{type:'Input',state:true,initial:()=>blank},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'追加できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  told:{type:'str?',state:true,note:'以前の依頼を照会した結果'},
  request:{type:'Message?',state:true},
  problems:{type:'Problems',note:'入力の誤り。形と重複は入力の間に、空の欄は追加しようとした後に示す',get:({input:x,model,checked}:Scope)=>problemsOf(x,model.subs,checked)},
  pending:{type:'SourceControl.Request[]',note:'結果が分からない追加の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='addChild')},
  unsure:{type:'boolean',note:'追加の結果が分からないか。二重に加えないよう、確かめるまで追加できない',get:({pending}:Scope)=>!!pending.length},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({input:x}:Scope)=>!!(x.name||x.path||x.url||x.branch)}
 },
 events:{
  operate:{args:['SourceControl.Operation'],returns:'SourceControl.Outcome',note:'追加と、結果の照会の要求。答え方は、ソース管理（SCR-000021）と同じ'},
  created:{args:['text','text'],note:'加えた子の名前と、結果の文。置く側は、この画面を閉じて、その子を選ぶ'},
  close:{note:'加えずに閉じる要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい。答えた時点では入力を消さない'}
 },
 methods:{
  fill:{args:['InputPart','text'],run:({input:x,setInput}:Methods,part:keyof Input,value:string)=>setInput({...x,[part]:value})},
  save:{run:({input:x,model,unsure,operate,created,setChecked,setFailure,setSent,setTold,afterUpdate,children}:Methods)=>{
   setChecked(true);setTold(undefined)
   const wrong=problemsOf(x,model.subs,true)
   if(unsure||!model.edit||wrong.name||wrong.path||wrong.url)return
   const name=x.name.trim(),r=operate({do:'addChild',name,path:x.path.trim(),url:x.url.trim(),branch:x.branch.trim()})
   if(r.status==='Done')created(name,r.text)
   else{setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown')afterUpdate(()=>children.Form?.focus())}
  }},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの入力から出した依頼だけで閉じ、以前の依頼は結果だけを示して入力を残す',run:({operate,input:x,created,sent,setSent,setFailure,setTold,afterUpdate,children}:Methods,id:string)=>{
   const r=operate({do:'inquire',request:id})
   if(r.status==='Unknown'){setTold(str('Workbench.Shared.StillUnsure'));return}
   afterUpdate(()=>children.Form?.focus())
   if(id!==sent){setTold(r.text);return}
   setSent(undefined);setTold(undefined)
   if(r.status==='Done')created(r.name??x.name.trim(),r.text);else setFailure(r.text)
  }},
  unsaved:{public:true,returns:'boolean',note:'書きかけの入力があるか',run:({written}:Methods)=>written},
  requestClose:{public:true,note:'閉じる要求。書きかけの入力があれば、先に確かめる',run:({unsaved,close,setRequest}:Methods)=>{if(unsaved())setRequest({id:newId(),kind:'Workbench.AddSubmodule.Discard'});else close()}},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.AddSubmodule.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,close}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(request.kind==='Workbench.AddSubmodule.LeaveWithInput')decideLeave(request.args.turn,to.answer==='confirm')
   else if(to.answer==='confirm')close()
  }}
 },
 messages:{
  Discard:{key:'K001',note:'書きかけの入力を残したまま閉じる前',events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K003',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.AddSubmodule.LeaveLoss'))}
 },
 composition:{group:[
  frame('Form',{...stack,Gap:'L6'},[
   muted('Note',str('Workbench.AddSubmodule.Note')),
   unsettled(),
   when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
   input('NewName',str('Workbench.AddSubmodule.Name'),'name'),
   input('NewPath',str('Workbench.AddSubmodule.Path'),'path',{placeholder:'packages/design-tokens'}),
   input('NewUrl',str('Workbench.AddSubmodule.Url'),'url',{placeholder:'https://git.example.com/team/design-tokens.git'}),
   input('NewBranch',str('Workbench.AddSubmodule.Branch'),'branch',{},false),
   muted('TaskNote',str('Workbench.AddSubmodule.TaskNote')),
   when(not('model.edit'),paragraph('Denied',str('Workbench.Shared.ReadOnly'))),
   failure,
   frame('Acts',{...row,Justify:'End'},[button('Cancel',str('Standard.Action.Cancel'),event('requestClose')),button('Save',str('Workbench.AddSubmodule.Save'),event('save'),{disabled:any('unsure',not('model.edit'))},'Primary')])
  ]),
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
/** 入力の誤り。all が真なら、空の欄も誤りとする。 */
function problemsOf(x:Input,known:readonly Child[],all:boolean):Readonly<{name?:Str;path?:Str;url?:Str;branch?:Str}>{
 const name=x.name.trim(),path=x.path.trim(),url=x.url.trim(),lack=(name:Str)=>all?str('Workbench.Shared.Required',{name}):undefined,
  ofName=!name?lack(str('Workbench.AddSubmodule.Name')):known.some(c=>c.name===name)?str('Workbench.AddSubmodule.Name.Used'):undefined,
  ofPath=!path?lack(str('Workbench.AddSubmodule.Path')):/^[/\\]|^[A-Za-z]:|\\/.test(path)||path.split('/').some(p=>!p||p==='.'||p==='..')?str('Workbench.AddSubmodule.Path.Wrong'):known.some(c=>c.path===path||c.path.startsWith(path+'/')||path.startsWith(c.path+'/'))?str('Workbench.AddSubmodule.Path.Used'):undefined,
  ofUrl=!url?lack(str('Workbench.AddSubmodule.Url')):!/^https:\/\/[^\s@]+$/.test(url)?str('Workbench.AddSubmodule.Url.Wrong'):undefined
 return {...(ofName?{name:ofName}:{}),...(ofPath?{path:ofPath}:{}),...(ofUrl?{url:ofUrl}:{})}
}
