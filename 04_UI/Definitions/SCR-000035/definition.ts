import {bind,choose,equals,event,messages,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {CreateTopicMethods as Methods,CreateTopicScope as Scope,Input,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000035'
import type {Model} from '@ui/Workbench/screens/SCR-000026'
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
const newId=()=>'n'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const blankOf=(model:Model):Input=>({title:'',summary:'',owner:model.me,state:'Open'})
const input=(id:string,label:Str,of:string,key:keyof Input,props:Box={},required=false):Placed=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},required)
export default {
 id:'SCR-000035',
 name:'CreateTopic',
 types:{
  LeavePurpose:['Move','SignOut'],
  Input:{title:'text',summary:'text',owner:'text',state:'text'},
  InputPart:['title','summary','owner','state'],
  Choice:{id:'text',label:'str'}
 },
 properties:{
  model:{type:'Topics.Model',note:'トピック・宿題・会議の記録。候補の人と、結果が分からない依頼を読む'},
  input:{type:'Input',state:true,initial:({model}:Pick<Scope,'model'>)=>blankOf(model),note:'選んでいるトピックの内容は引き継がない'},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'作れなかった理由'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  told:{type:'str?',state:true,note:'以前の依頼を照会した結果'},
  request:{type:'Message?',state:true},
  pending:{type:'Topics.Request[]',note:'結果が分からない作成の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='topic')},
  unsure:{type:'boolean',note:'作成の結果が分からないか。二重に作らないよう、確かめるまで作れない',get:({pending}:Scope)=>!!pending.length},
  lacksTitle:{type:'boolean',get:({checked,input:x}:Scope)=>checked&&!x.title.trim()},
  people:{type:'Choice[]',get:({model}:Scope)=>model.people.map(id=>({id,label:id}))},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({input:x,model}:Scope)=>{const b=blankOf(model);return (Object.keys(b) as (keyof Input)[]).some(k=>x[k]!==b[k])}}
 },
 events:{
  execute:{args:['Topics.Command'],returns:'Topics.Outcome',note:'作成と、結果の照会の要求。答え方は、トピック（SCR-000026）と同じ。作れたら created に番号を返す'},
  created:{args:['text'],note:'作ったトピックの番号。置く側は、この画面を閉じて、その対象を選ぶ'},
  close:{note:'作らずに閉じる要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい。答えた時点では入力を消さない'}
 },
 methods:{
  fill:{args:['InputPart','text'],run:({input:x,setInput}:Methods,part:keyof Input,value:string)=>setInput({...x,[part]:value})},
  save:{run:({input:x,unsure,execute,created,setChecked,setFailure,setSent,setTold,afterUpdate,children}:Methods)=>{
   setChecked(true);setTold(undefined)
   if(unsure||!x.title.trim())return
   const r=execute({do:'createTopic',title:x.title.trim(),summary:x.summary.trim(),owner:x.owner,state:x.state})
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
  requestClose:{public:true,note:'閉じる要求。書きかけの入力があれば、先に確かめる',run:({unsaved,close,setRequest}:Methods)=>{if(unsaved())setRequest({id:newId(),kind:'Workbench.CreateTopic.Discard'});else close()}},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.CreateTopic.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,close}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(request.kind==='Workbench.CreateTopic.LeaveWithInput')decideLeave(request.args.turn,to.answer==='confirm')
   else if(to.answer==='confirm')close()
  }}
 },
 messages:{
  Discard:{key:'K001',note:'書きかけの入力を残したまま閉じる前',events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K003',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.CreateTopic.LeaveLoss'))}
 },
 composition:{group:[
  frame('Form',{...stack,Gap:'L6'},[
   muted('Note',str('Workbench.CreateTopic.Note')),
   unsettled(),
   when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
   input('NewTitle',str('Workbench.Topics.Title'),'TextField.Primary','title',{invalid:bind('lacksTitle'),error:choose('lacksTitle',str('Workbench.Shared.Required',{name:str('Workbench.Topics.Title')}))},true),
   input('NewSummary',str('Workbench.Topics.Summary'),'TextArea.Primary','summary',{rows:5}),
   input('NewOwner',str('Workbench.Topics.Owner'),'Select.Primary','owner',{options:bind('people')}),
   input('NewState',str('Workbench.Topics.State'),'Select.Primary','state',{options:[{id:'Open',label:str('Workbench.Topics.State.Open')},{id:'Waiting',label:str('Workbench.Topics.State.Waiting')},{id:'Held',label:str('Workbench.Topics.State.Held')}]}),
   failure,
   frame('Acts',{...row,Justify:'End'},[button('Cancel',str('Standard.Action.Cancel'),event('requestClose')),button('Save',str('Workbench.CreateTopic.Save'),event('save'),{disabled:bind('unsure')},'Primary')])
  ]),
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
