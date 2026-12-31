import {all,bind,choose,equals,event,messages,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {CreateMeetingMethods as Methods,CreateMeetingScope as Scope,Input,LeavePurpose,Message,MessageAnswer} from '@ui/Workbench/screens/SCR-000036'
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
const strong=(id:string,value:Value):Placed=>text(id,'BodyLarge',value,{role:'Strong',weight:'Bold'})
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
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
type Minutes=Readonly<{title:string;held:string;people:readonly string[];summary:string;agenda:readonly Readonly<{id:string;title:string;text:string}>[];carry:readonly string[]}>
type MinutesState=Readonly<{input:Minutes;setInput:(to:Minutes)=>void;lastAgenda:number}>
const minutesTypes={
 Input:{title:'text',held:'text',people:'text[]',summary:'text',agenda:'Topics.Agenda[]',carry:'text[]'},
 InputPart:['title','held','summary'],
 AgendaPart:['title','text'],
 AgendaRow:{id:'text',title:'text',text:'text',lacks:'boolean',name:'str',used:'boolean'},
 Named:{id:'text',label:'text'}
} as const
const agendaOf=(x:Minutes)=>x.agenda.filter(g=>g.title.trim()||g.text.trim())
const incomplete=(x:Minutes)=>!x.title.trim()||!x.held||!x.people.length||agendaOf(x).some(g=>!g.title.trim())
const minutesFields=():readonly Placed[]=>{
 const required=(key:string,label:Str):Box=>({invalid:bind('lacks.'+key),error:choose('lacks.'+key,str('Workbench.Shared.Required',{name:label}))}),
  own=(id:string,label:Str,of:string,key:string,props:Box,must=false)=>field(id,label,of,{value:bind('input.'+key),onChange:event('fill',key,raised()),...props},must),
  title=str('Workbench.Meetings.Title'),held=str('Workbench.Meetings.Held'),people=str('Workbench.Meetings.People'),part=str('Workbench.Meetings.Agenda.Title'),carry=str('Workbench.Meetings.CarryChoice')
 return [
  own('MeetingTitle',title,'TextField.Primary','title',required('title',title),true),
  own('MeetingHeld',held,'DateField.DateTime','held',{region:'Asia/Tokyo',...required('held',held)},true),
  {part:'MeetingPeople',of:'CheckboxGroup.Primary',props:{label:people,options:bind('people'),value:bind('input.people'),error:choose('lacks.people',str('Workbench.Shared.Required',{name:people})),onChange:event('choosePeople',raised())}},
  own('MeetingSummary',str('Workbench.Meetings.Summary'),'TextArea.Primary','summary',{rows:3}),
  strong('AgendaHeading',str('Workbench.Meetings.Agenda')),
  {part:'AgendaRow',of:'Container.Card',each:{of:bind('agendaRows'),as:'g',key:bind('g.id')},children:[frame('AgendaBody',stack,[
   frame('AgendaHead',line,[strong('AgendaNo',bind('g.name')),{...iconButton('DropAgenda','close',str('Workbench.Meetings.Agenda.Drop',{name:bind('g.name')}),event('dropAgenda',bind('g.id'))),when:all(not(equals('agendaRows.length',1)),not('g.used'))}]),
   when(bind('g.used'),muted('AgendaUsed',str('Workbench.Meetings.Agenda.Used'))),
   field('AgendaName',part,'TextField.Primary',{value:bind('g.title'),onChange:event('fillAgenda',bind('g.id'),'title',raised()),invalid:bind('g.lacks'),error:choose('g.lacks',str('Workbench.Shared.Required',{name:part}))}),
   field('AgendaText',str('Workbench.Meetings.Agenda.Text'),'TextArea.Primary',{value:bind('g.text'),rows:3,onChange:event('fillAgenda',bind('g.id'),'text',raised())})
  ])]},
  frame('AgendaActs',row,[button('AddAgenda',str('Workbench.Meetings.Agenda.Add'),event('addAgenda'))]),
  strong('CarryHeading',carry),
  when(equals('offers.length',0),muted('NoCarry',str('Workbench.Meetings.NoCarryChoice'))),
  when(not(equals('offers.length',0)),{part:'MeetingCarry',of:'CheckboxGroup.Primary',props:{label:carry,options:bind('offers'),value:bind('input.carry'),error:choose('lacks.carry',str('Workbench.Meetings.CarryLate')),onChange:event('chooseCarry',raised())}}),
  muted('CarryNote',str('Workbench.Meetings.CarryNote'))
 ]
}
let issued=0
/** 要求ごとの番号。同じ内容の確認を続けて出しても、別の要求として扱う。 */
const newId=()=>'g'+(++issued)
/** 答えを受けた確認。二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Message>()
const blankOf=(model:Model):Input=>({title:'',held:model.today+'T10:00',people:[model.me],summary:'',agenda:[{id:'01',title:'',text:''}],carry:[]})
const same=(a:Input,b:Input)=>JSON.stringify(a)===JSON.stringify(b)
export default {
 id:'SCR-000036',
 name:'CreateMeeting',
 types:{
  LeavePurpose:['Move','SignOut'],
  ...minutesTypes,
  Lacks:{title:'boolean',held:'boolean',people:'boolean',carry:'boolean'}
 },
 properties:{
  model:{type:'Topics.Model',note:'トピック・宿題・会議の記録。候補の人・未完了の宿題と、結果が分からない依頼を読む'},
  input:{type:'Input',state:true,initial:({model}:Pick<Scope,'model'>)=>blankOf(model),note:'選んでいる会議の内容は引き継がない'},
  checked:{type:'boolean',state:true,default:false,note:'空の欄の誤りを示すか'},
  failure:{type:'str?',state:true,note:'登録できなかった理由'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  told:{type:'str?',state:true,note:'以前の依頼を照会した結果'},
  request:{type:'Message?',state:true},
  pending:{type:'Topics.Request[]',note:'結果が分からない登録の依頼',get:({model}:Scope)=>model.requests.filter(x=>x.target==='meeting')},
  unsure:{type:'boolean',note:'登録の結果が分からないか。二重に登録しないよう、確かめるまで登録できない',get:({pending}:Scope)=>!!pending.length},
  lacks:{type:'Lacks',note:'空のまま残っている必須の欄と、開催日時より後の会議から引き継ごうとした宿題',get:({checked,input:x,model}:Scope)=>({carry:!!x.held&&model.actions.some(a=>x.carry.includes(a.id)&&(model.meetings.find(m=>m.id===a.source?.meeting)?.held??'')>=x.held),title:checked&&!x.title.trim(),held:checked&&!x.held,people:checked&&!x.people.length})},
  agendaRows:{type:'AgendaRow[]',get:({input:x,checked}:Scope)=>x.agenda.map(g=>({...g,lacks:checked&&!g.title.trim()&&!!g.text.trim(),name:str('Workbench.Meetings.Agenda.Name',{no:g.id}),used:false}))},
  lastAgenda:{type:'number',note:'新しい会議では、使った番号がない',get:()=>0},
  people:{type:'Named[]',get:({model}:Scope)=>model.people.map(id=>({id,label:id}))},
  offers:{type:'Named[]',note:'引き継げる宿題。書いている開催日時より前の会議から出た、未完了のものと、すでに選んだもの',get:({model,input:x}:Scope)=>model.actions.filter(a=>{const from=model.meetings.find(m=>m.id===a.source?.meeting);return x.carry.includes(a.id)||!a.done&&!!from&&from.held<x.held}).map(a=>({id:a.id,label:'#'+a.id+'　'+a.text+'（'+(a.owner??'—')+' · '+(a.source?.meeting??'')+'）'}))},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({input:x,model}:Scope)=>!same(x,blankOf(model))}
 },
 events:{
  execute:{args:['Topics.Command'],returns:'Topics.Outcome',note:'登録と、結果の照会の要求。答え方は、トピック（SCR-000026）と同じ。登録できたら created に番号を返す'},
  created:{args:['text'],note:'登録した会議の番号。置く側は、この画面を閉じて、その会議を選ぶ'},
  close:{note:'登録せずに閉じる要求'},
  decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよい。答えた時点では入力を消さない'}
 },
 methods:{
  fill:{args:['InputPart','text'],run:({input:x,setInput}:MinutesState,part:'title'|'held'|'summary',value:string)=>setInput({...x,[part]:value})},
  choosePeople:{args:['text[]'],run:({input:x,setInput}:MinutesState,people:readonly string[])=>setInput({...x,people})},
  chooseCarry:{args:['text[]'],run:({input:x,setInput}:MinutesState,carry:readonly string[])=>setInput({...x,carry})},
  fillAgenda:{args:['text','AgendaPart','text'],run:({input:x,setInput}:MinutesState,id:string,part:'title'|'text',value:string)=>setInput({...x,agenda:x.agenda.map(g=>g.id===id?{...g,[part]:value}:g)})},
  addAgenda:{note:'議題を加える。番号は、使ったものより大きくする。前の改訂と、宿題・記録の出所に使った番号も、もう一度使わない',run:({input:x,setInput,lastAgenda}:MinutesState)=>setInput({...x,agenda:[...x.agenda,{id:String(Math.max(lastAgenda,...x.agenda.map(g=>Number(g.id)))+1).padStart(2,'0'),title:'',text:''}]})},
  dropAgenda:{args:['text'],run:({input:x,setInput}:MinutesState,id:string)=>setInput({...x,agenda:x.agenda.filter(g=>g.id!==id)})},
  save:{run:({input:x,unsure,lacks,model,execute,created,setChecked,setFailure,setSent,setTold,afterUpdate,children}:Methods)=>{
   setChecked(true);setTold(undefined)
   if(unsure||incomplete(x)||lacks.carry)return
   const carry=x.carry.flatMap(id=>{const a=model.actions.find(y=>y.id===id);return a?.source?[{from:a.source.meeting,action:id,then:a.condition??a.text}]:[]}),
    r=execute({do:'createMeeting',title:x.title.trim(),held:x.held,people:x.people,summary:x.summary.trim(),agenda:agendaOf(x),carry})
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
  requestClose:{public:true,note:'閉じる要求。書きかけの入力があれば、先に確かめる',run:({unsaved,close,setRequest}:Methods)=>{if(unsaved())setRequest({id:newId(),kind:'Workbench.CreateMeeting.Discard'});else close()}},
  confirmLeave:{public:true,args:['text','LeavePurpose'],note:'失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える',run:({setRequest}:Methods,turn:string,purpose:LeavePurpose)=>setRequest({id:newId(),kind:'Workbench.CreateMeeting.LeaveWithInput',args:{turn,purpose}})},
  settle:{args:['MessageAnswer'],note:'確認への答え。待っている確認と違う答えと、二度目の答えは使わない',run:({request,setRequest,decideLeave,close}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(request.kind==='Workbench.CreateMeeting.LeaveWithInput')decideLeave(request.args.turn,to.answer==='confirm')
   else if(to.answer==='confirm')close()
  }}
 },
 messages:{
  Discard:{key:'K001',note:'書きかけの入力を残したまま閉じる前',events:asked,priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K004',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{turn:'text',purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.CreateMeeting.LeaveLoss'))}
 },
 composition:{group:[
  frame('Form',{...stack,Gap:'L6'},[
   unsettled(),
   when(present('told'),{...paragraph('Told',bind('told')),props:{role:'Status'}}),
   ...minutesFields(),
   failure,
   frame('Acts',{...row,Justify:'End'},[button('Cancel',str('Standard.Action.Cancel'),event('requestClose')),button('Save',str('Workbench.CreateMeeting.Save'),event('save'),{disabled:bind('unsure')},'Primary')])
  ]),
  messages('request',event('settle',raised(0)))
 ]}
} satisfies ScreenDefinition
