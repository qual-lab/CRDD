import {all,any,bind,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Form,Reference,Role,Shown,User,View,UserManagementMethods as Methods,UserManagementScope as Scope} from '@ui/Workbench/screens/SCR-000032'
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
const listOf=(id:string,label:Value,of:string,empty:Value,item:Box,trailing?:readonly Placed[]):Placed=>({part:id,of:'List.Primary',props:{label},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'ListItem.Primary',each:{of:bind(of),as:'x',key:bind('x.id')},props:item,...(trailing?{slots:{trailing}}:{})}]
}})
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
const listNotice:Placed={...frame('ListNotices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[
 requests('Made','made','InquireMade'),
 when(present('told'),{...paragraph('ListNotice',bind('told')),props:{role:'Status'}})
]),when:any(present('told'),not(equals('made.length',0)))}
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
export const views=[
 {id:'users',label:str('Workbench.UserManagement.View.Users')},
 {id:'approvers',label:str('Workbench.UserManagement.View.Approvers')},
 {id:'records',label:str('Workbench.UserManagement.View.Records')}
] as const
const roles=['Administrator','Manager','Developer'] as const
const name=str('Workbench.Function.Users')
const roleNames={Administrator:str('Workbench.UserManagement.Role.Administrator'),Manager:str('Workbench.UserManagement.Role.Manager'),Developer:str('Workbench.UserManagement.Role.Developer')} as const
const stateNames={Active:str('Workbench.UserManagement.State.Active'),Pending:str('Workbench.UserManagement.State.Pending'),Expired:str('Workbench.UserManagement.State.Expired'),Ended:str('Workbench.UserManagement.State.Ended')} as const
const roleLabel=(path:string)=>choose(equals(path,'Administrator'),str('Workbench.UserManagement.Role.Administrator'),choose(equals(path,'Manager'),str('Workbench.UserManagement.Role.Manager'),str('Workbench.UserManagement.Role.Developer')))
const stateLabel=(path:string)=>choose(equals(path,'Active'),str('Workbench.UserManagement.State.Active'),choose(equals(path,'Pending'),str('Workbench.UserManagement.State.Pending'),choose(equals(path,'Expired'),str('Workbench.UserManagement.State.Expired'),str('Workbench.UserManagement.State.Ended'))))
const stateTone=(path:string)=>choose(equals(path,'Active'),'Success',choose(equals(path,'Pending'),'Warning',choose(equals(path,'Expired'),'Error','Quiet')))
/** 確認の間に対象か権限が変わったとき。 */
const changed=str('Workbench.UserManagement.Changed')
const blank={name:'',role:'Developer',address:''} as const
const ready=equals('model.status','Ready'),administrator=equals('model.role','Administrator'),reading=equals('mode','none')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.UserManagement.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',PaddingInline:'None'}}},children:[
 listNotice,
 when(not(equals('shown.length',0)),{part:'Users',of:'List.Primary',props:{label:str('Workbench.UserManagement.List')},children:[
  {part:'UserItem',of:'ListItem.Primary',each:{of:bind('shown'),as:'x',key:bind('x.id')},props:{title:bind('x.label'),overline:roleLabel('x.role'),supporting:bind('x.address'),selected:equals('x.id',bind('selectedId')),chevron:bind('narrow'),onSelect:event('choose',bind('x.id'))},slots:{
   leading:[{part:'Face',of:'Avatar.Medium',props:{initials:bind('x.initials')}}],
   trailing:[badge('UserState',stateLabel('x.state'),stateTone('x.state'))]
  }}
 ]}),
 when(equals('shown.length',0),state('NoUsers',choose('filtered','NoResults','Empty'),choose('filtered',str('Workbench.UserManagement.NoMatch'),str('Workbench.UserManagement.None'))))
]}
const records=(id:string,of:string):Placed=>listOf(id,str('Workbench.UserManagement.Records'),of,str('Workbench.UserManagement.NoRecords'),{title:bind('x.text'),overline:bind('x.at'),supporting:bind('x.by')})
const detailReading:Placed={...sections('UserSections',str('Workbench.UserManagement.Sections'),bind('selectedId'),[
 {id:'base',title:str('Workbench.UserManagement.Section.Base'),content:[
  pairs('BasePairs',pair('UserRole',str('Workbench.UserManagement.Role'),roleLabel('user.role')),pair('UserStateNow',str('Workbench.UserManagement.State'),stateLabel('user.state')),{...pair('Manages',str('Workbench.UserManagement.Manages'),choose(equals('user.manages','Confirmed'),str('Workbench.UserManagement.Manages.Yes'),str('Workbench.UserManagement.Manages.No'))),when:present('user.manages')}),
  secondary('RoleNote',str('Workbench.UserManagement.RoleNote')),
  when(bind('last'),paragraph('LastNote',str('Workbench.UserManagement.Last'))),
  when(all(not('changeable'),not('last')),secondary('RoleDenied',str('Workbench.UserManagement.RoleDenied')))
 ]},
 {id:'login',title:str('Workbench.UserManagement.Section.Login'),content:[
  pairs('LoginPairs',pair('Address',str('Workbench.UserManagement.Address'),bind('user.address')),pair('RegisteredBy',str('Workbench.UserManagement.RegisteredBy'),bind('user.registeredBy')),pair('RegisteredAt',str('Workbench.UserManagement.RegisteredAt'),bind('user.registeredAt'))),
  when(present('user.loginAt'),pair('LoginAt',str('Workbench.UserManagement.LoginAt'),bind('user.loginAt'))),
  {group:[
   pair('Until',str('Workbench.UserManagement.Until'),bind('user.until')),
   paragraph('InviteNote',str('Workbench.UserManagement.Invite.Note')),
   {part:'SignInUrl',of:'Identifier.Primary',props:{value:bind('model.url'),essential:true}},
   when(administrator,frame('InviteActs',row,[
    button('Extend',str('Workbench.UserManagement.Extend'),event('extend'),{disabled:present('pending')}),
    button('Withdraw',str('Workbench.UserManagement.Withdraw'),event('askWithdraw'),{disabled:present('pending')},'Danger')
   ])),
   when(not(administrator),secondary('InviteDenied',str('Workbench.UserManagement.Invite.Denied')))
  ],when:all(present('user.until'),any(equals('user.state','Pending'),equals('user.state','Expired')))}
 ]},
 {id:'leaving',title:str('Workbench.UserManagement.Section.Leaving'),content:[
  {group:[
   paragraph('LeavingNote',str('Workbench.UserManagement.Leaving.Note')),
   frame('LeavingActs',row,[
    when(equals('user.role','Administrator'),button('ToHandover',str('Workbench.UserManagement.ToHandover'),event('leave',{to:'handover',item:bind('user.id')}))),
    button('ToOffboarding',str('Workbench.UserManagement.ToOffboarding'),event('leave',{to:'offboarding',item:bind('user.id')})),
    button('ToRevocation',str('Workbench.UserManagement.ToRevocation'),event('leave',{to:'revocation',item:bind('user.id')}),undefined,'Danger')
   ])
  ],when:all(administrator,equals('user.state','Active'))},
  when(all(administrator,not(equals('user.state','Active'))),secondary('LeavingNone',str('Workbench.UserManagement.Leaving.None'))),
  when(not(administrator),secondary('LeavingDenied',str('Workbench.UserManagement.Leaving.Denied')))
 ]},
 {id:'history',title:str('Workbench.UserManagement.Records'),content:[records('UserRecords','own')]}
]),when:all(present('user'),reading)}
const editor:Placed={part:'Editor',of:'Frame.Primary',when:any(equals('mode','edit'),equals('mode','register')),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'}},children:[
 strong('EditorTitle',choose(equals('mode','edit'),str('Workbench.UserManagement.Edit'),str('Workbench.UserManagement.Register'))),
 when(equals('mode','register'),secondary('RegisterNote',str('Workbench.UserManagement.Register.Note'))),
 field('FormName',str('Workbench.UserManagement.Name'),'TextField.Primary',{value:bind('form.name'),onChange:event('fill','name',raised()),invalid:present('nameProblem'),error:bind('nameProblem')},true),
 when(equals('mode','register'),field('FormAddress',str('Workbench.UserManagement.Address.Field'),'TextField.Primary',{value:bind('form.address'),onChange:event('fill','address',raised()),invalid:present('addressProblem'),error:bind('addressProblem')},true)),
 field('FormRole',str('Workbench.UserManagement.Role'),'Select.Primary',{value:bind('form.role'),options:bind('roleChoices'),onChange:event('fill','role',raised()),description:str('Workbench.UserManagement.RoleNote')}),
 failure,
 frame('EditorActs',{...row,Justify:'End'},[button('CancelEdit',str('Standard.Action.Cancel'),event('askClose')),button('Submit',choose(equals('mode','edit'),str('Workbench.UserManagement.Save'),str('Workbench.UserManagement.Register.Run')),event('submit'),{disabled:present('pending')},'Primary')])
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.UserManagement.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedId'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[
  {...badge('DetailState',stateLabel('user.state'),stateTone('user.state')),when:all(present('user'),not(equals('mode','register')))},
  frame('DetailActs',{...row,Gap:'L3'},[
   when(all(present('user'),reading,'changeable',equals('user.state','Active'),not(present('pending'))),button('Edit',str('Workbench.UserManagement.Edit'),event('beginEdit')))
  ])
 ]),
 when(all(present('user'),not(equals('mode','register'))),text('DetailTitle','HeadingSmall',bind('user.name'),{role:'Heading2',tone:'Strong'})),
 unsettled(),outcome
])]},children:[
 editor,detailReading,
 when(all(not(present('user')),reading),state('NoUser',choose(equals('selectedId',''),'Unselected','Empty'),choose(equals('selectedId',''),str('Workbench.UserManagement.Unselected'),str('Workbench.Shared.Missing',{id:bind('selectedId')})),choose(equals('selectedId',''),undefined,str('Workbench.Shared.MissingAdvice'))))
]}
const page=(id:string,label:Value,...children:readonly Placed[]):Placed=>({part:id,of:'Container.Panel',props:{label,memoryId:concat(bind('memoryId'),' ',bind('view'))},appearance:scrolling,children:[frame(id+'Body',{WidthMode:'Fill',Gap:'L6',PaddingInline:'L6',PaddingBlock:'L6'},children)]})
const approvers:Placed=when(equals('view','approvers'),page('Approvers',str('Workbench.UserManagement.View.Approvers'),
 paragraph('ApproverNote',str('Workbench.UserManagement.Approver.Note')),
 when(not(present('model.approval')),paragraph('ApproverNone',str('Workbench.UserManagement.Approver.None'))),
 {group:[
  pairs('ApprovalPairs',pair('Needed',str('Workbench.UserManagement.Needed'),str('Workbench.UserManagement.Needed.Count',{count:bind('model.approval.needed')})),pair('Valid',str('Workbench.UserManagement.Valid'),str('Workbench.UserManagement.Valid.Count',{count:bind('valid')})),pair('Basis',str('Workbench.UserManagement.Basis'),bind('model.approval.basis')),pair('Named',str('Workbench.UserManagement.Named'),concat(bind('model.approval.by'),'　',bind('model.approval.at')))),
  when(bind('short'),{...paragraph('ApproverShort',str('Workbench.UserManagement.Approver.Short')),props:{role:'Alert'}}),
  {part:'ApproverList',of:'List.Primary',props:{label:str('Workbench.UserManagement.Approver.List')},children:[{part:'ApproverItem',of:'ListItem.Primary',each:{of:bind('model.approval.approvers'),as:'x',key:bind('x.id')},props:{title:bind('x.name'),supporting:choose('x.valid',str('Workbench.UserManagement.Approver.Valid'),bind('x.reason'))},slots:{trailing:[badge('ApproverState',choose('x.valid',str('Workbench.UserManagement.Approver.Usable'),str('Workbench.UserManagement.Approver.Unusable')),choose('x.valid','Success','Warning'))]}}]}
 ],when:all(present('model.approval'),not(equals('mode','approvers')))},
 when(all(administrator,not(equals('mode','approvers'))),frame('ApproverActs',row,[button('EditApprovers',str('Workbench.UserManagement.Approver.Edit'),event('beginApprovers'),{disabled:present('pending')})])),
 when(not(administrator),secondary('ApproverDenied',str('Workbench.UserManagement.Approver.Denied'))),
 {part:'ApproverEditor',of:'Frame.Primary',when:equals('mode','approvers'),appearance:{Container:{...stack,Gap:'L6'}},children:[
  {part:'People',of:'CheckboxGroup.Primary',props:{label:str('Workbench.UserManagement.Approver.People'),options:bind('people'),value:bind('named'),onChange:event('namePeople',raised())}},
  when(present('unusable'),{...paragraph('ApproverDropped',str('Workbench.UserManagement.Approver.Dropped',{names:bind('unusable')})),props:{role:'Status'}}),
  when(equals('named.length',0),paragraph('ApproverEmpty',str('Workbench.UserManagement.Approver.Empty'))),
  {group:[
   field('NeededChoice',str('Workbench.UserManagement.Needed'),'Select.Primary',{value:bind('needed'),options:bind('neededChoices'),onChange:event('chooseNeeded'),invalid:bind('over'),error:choose('over',str('Workbench.UserManagement.Needed.Over'))}),
   field('BasisText',str('Workbench.UserManagement.Basis'),'TextField.Primary',{value:bind('basis'),onChange:event('writeBasis'),invalid:present('basisProblem'),error:bind('basisProblem'),description:str('Workbench.UserManagement.Basis.Note')},true)
  ],when:not(equals('named.length',0))},
  {...failure,part:'ApproverFailure'},
  frame('ApproverEditorActs',{...row,Justify:'End'},[button('CancelApprovers',str('Standard.Action.Cancel'),event('askClose')),button('SaveApprovers',str('Workbench.UserManagement.Save'),event('submit'),{disabled:present('pending')},'Primary')])
 ]},
 requests('ApproverPending','pending','ApproverInquire'),{...outcome,part:'ApproverNotice'}
))
const history:Placed=when(equals('view','records'),page('History',str('Workbench.UserManagement.View.Records'),
 strong('ProcedureTitle',str('Workbench.UserManagement.Procedures')),
 listOf('Procedures',str('Workbench.UserManagement.Procedures'),'model.procedures',str('Workbench.UserManagement.NoProcedures'),{title:bind('x.title'),overline:bind('x.id'),supporting:bind('x.state'),onSelect:choose(administrator,event('openProcedure',bind('x.id')))}),
 when(not(administrator),secondary('ProcedureDenied',str('Workbench.UserManagement.Procedures.Denied'))),
 strong('RecordTitle',str('Workbench.UserManagement.Records')),
 records('AllRecords','model.records')
))
export default {
 id:'SCR-000032',
 name:'UserManagement',
 types:{
  Detail:{key:'text',value:'text'},
  LeavePurpose:['Move','SignOut'],
  View:views.map(x=>x.id),
  Status:['Ready','Loading','Failure','Denied'],
  Role:[...roles],
  // Ended は、利用を終えたか失効した登録。履歴のために残る。
  UserState:['Active','Pending','Expired','Ended'],
  // 資格があることと、実際に管理できると確かめたことを分ける。
  Manages:['Confirmed','Unconfirmed'],
  User:{id:'text',name:'text',initials:'text',role:'Role',state:'UserState',address:'text',registeredBy:'text',registeredAt:'text',until:'text?',loginAt:'text?',manages:'Manages?'},
  Approver:{id:'text',name:'text',valid:'boolean',reason:'text?'},
  Approval:{approvers:'Approver[]',needed:'number',basis:'text',by:'text',at:'text'},
  Record:{id:'text',at:'text',by:'text',text:'text',user:'text?'},
  ProcedureKind:['handover','revocation','offboarding'],
  Procedure:{id:'text',kind:'ProcedureKind',title:'text',state:'text',user:'text'},
  // target は、登録なら register、承認者の指定なら approvers、ほかは利用者の番号。
  // command は頼んだ内容で、結果が分かるまで、利用者の値には反映しない。
  Request:{id:'text',target:'text',label:'text',command:'Command'},
  // role は、操作する本人の役割。url は、初回ログインで使う共通のURL。revision は、利用者と承認者の指定の、いまの版。
  Model:{status:'Status',viewer:'text',role:'Role',url:'text',revision:'text',users:'User[]',approval:'Approval?',records:'Record[]',procedures:'Procedure[]',requests:'Request[]'},
  // revision は、確かめたときか、入力を開いたときの版。いまの版と違えば、置く側が断る。
  Command:[
   {do:['register'],name:'text',address:'text',role:'Role'},{do:['edit'],user:'text',name:'text',role:'Role',revision:'text'},{do:['extend','withdraw'],user:'text',revision:'text'},
   {do:['nameApprovers'],people:'text[]',needed:'number',basis:'text',revision:'text'},{do:['inquire'],request:'text'}
  ],
  OutcomeStatus:['Done','Refused','Unknown'],
  // request は、Unknown のとき model.requests に加えた依頼の番号。
  Outcome:{status:'OutcomeStatus',text:'text',created:'text?',request:'text?'},
  Reference:{to:'ProcedureKind',item:'text'},
  Arrival:{turn:'number',item:'text',part:'text?'},
  Shown:{id:'text',label:'str',initials:'text',role:'Role',state:'UserState',address:'text'},
  Choice:{id:'text',label:'str'},
  Named:{id:'text',label:'text'},
  Form:{name:'text',role:'Role',address:'text'},
  FormPart:['name','role','address'],
  Mode:['none','edit','register','approvers'],
  Act:['Register','Withdraw'],
  Result:{target:'text',text:'str'}
 },
 properties:{
  model:{type:'Model',note:'利用者と管理の記録。管理の資格を確かめた本人にだけ渡す。資格がないときは Denied とし、利用者の数も渡さない'},
  arrival:{type:'Arrival?',note:'別の画面から渡された利用者。turn が変わったときだけ選び直す'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・条件・位置を覚える名前。本人が同じ間だけ、同じ名前を渡す'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  initialView:{type:'text?',note:'最初の表示。別に開いた表示が、元の表示から始めるために使う。知らない値なら、いつもの最初の表示'},
  view:{type:'View',state:true,initial:({initialView}:Pick<Scope,'initialView'>)=>views.find(x=>x.id===initialView)?.id??'users',remember:'memoryId'},
  query:{type:'text',state:true,default:'',remember:'memoryId'},
  roleTerm:{type:'text',state:true,default:'',remember:'memoryId',note:'絞り込む役割。空の文字はすべて'},
  stateTerm:{type:'text',state:true,default:'',remember:'memoryId',note:'絞り込む状態。空の文字はすべて'},
  chosenId:{type:'text?',state:true,remember:'memoryId',note:'利用者が選んだ登録'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で、利用者が開いた段'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が選び直したときに着いていた番号'},
  mode:{type:'Mode',state:true,default:'none',resets:['memoryId'],note:'開いている入力'},
  form:{type:'Form',state:true,initial:()=>blank,resets:['memoryId'],note:'登録・編集の入力'},
  seen:{type:'text',state:true,default:'',note:'入力を開いたときの版'},
  unusable:{type:'text',state:true,default:'',resets:['memoryId'],note:'いまの指定のうち、有効な資格がないため選択から外した人'},
  named:{type:'text[]',state:true,default:[],resets:['memoryId'],note:'承認者に選んだ人'},
  needed:{type:'text',state:true,default:'1',resets:['memoryId'],note:'必要な承認の人数'},
  basis:{type:'text',state:true,default:'',resets:['memoryId'],note:'組織の決定の根拠'},
  checked:{type:'boolean',state:true,default:false,note:'入力の誤りを示すか'},
  sent:{type:'text?',state:true,note:'いまの入力から出した、結果が分からない依頼の番号'},
  failure:{type:'str?',state:true,note:'保存できなかった理由'},
  result:{type:'Result?',state:true,note:'最後の操作の結果と、その対象'},
  fresh:{type:'boolean',note:'まだ選び直していない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  filtered:{type:'boolean',get:({query,roleTerm,stateTerm}:Scope)=>!!(query.trim()||roleTerm||stateTerm)},
  shown:{type:'Shown[]',get:({model,query,roleTerm,stateTerm}:Scope):readonly Shown[]=>{const q=query.trim().toLowerCase();return model.users.filter(x=>(!roleTerm||x.role===roleTerm)&&(!stateTerm||x.state===stateTerm)&&(x.name+' '+x.address).toLowerCase().includes(q)).map(x=>({id:x.id,label:x.id===model.viewer?str('Workbench.UserManagement.Self',{name:x.name}):x.name,initials:x.initials,role:x.role,state:x.state,address:x.address}))}},
  selectedId:{type:'text',note:'選んだ利用者。まだ選んでいないときは、一覧の先頭',get:({arrival,fresh,chosenId,shown}:Scope)=>fresh&&arrival?arrival.item:chosenId??shown[0]?.id??''},
  step:{type:'number',note:'狭い幅で見せる段。0 は一覧、1 は詳細',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。一覧だけにしていても、別の画面から着いた対象は詳細も並べて見せる',get:({fresh,step,display}:Scope)=>fresh&&step>0&&display==='First'?'Both':display},
  user:{type:'User?',get:({model,selectedId}:Scope)=>model.users.find(x=>x.id===selectedId)},
  last:{type:'boolean',note:'管理できると確かめた、ただ一人の管理者か',get:({model,user}:Scope)=>!!user&&onlyManager(model.users,user)},
  changeable:{type:'boolean',note:'役割と表示名を変えられるか。管理者の登録を扱えるのは、管理者だけ',get:({model,user}:Scope)=>!!user&&mayHandle(model.role,user.role)},
  own:{type:'Record[]',note:'選んだ利用者の操作記録',get:({model,selectedId}:Scope)=>model.records.filter(x=>x.user===selectedId)},
  place:{type:'text',note:'結果と依頼を示す対象',get:({view,mode,selectedId}:Scope)=>view==='approvers'?'approvers':mode==='register'?'register':selectedId},
  pending:{type:'Request[]',get:({model,place}:Scope)=>model.requests.filter(x=>x.target===place)},
  made:{type:'Request[]',note:'まだ対象のない、登録の依頼。登録の入力を開いている間は、入力の側に示す',get:({model,mode}:Scope)=>mode==='register'?[]:model.requests.filter(x=>x.target==='register')},
  notice:{type:'str?',get:({result,place}:Scope)=>result?.target===place?result.text:undefined},
  told:{type:'str?',note:'一覧の側に示す結果。詳細が隠れているときと、対象がなくなったとき',get:({result,narrow,step,sides,selectedId}:Scope)=>result&&(!result.target||(narrow?!step:sides==='First')&&result.target===selectedId)?result.text:undefined},
  roleChoices:{type:'Choice[]',note:'割り当てられる役割。最後の管理者は、管理者のまま変えられない',get:({model,mode,last}:Scope)=>roles.filter(x=>mayHandle(model.role,x)&&(mode!=='edit'||!last||x==='Administrator')).map(id=>({id,label:roleNames[id]}))},
  roleTerms:{type:'Choice[]',get:()=>[{id:'',label:str('Workbench.UserManagement.AllRoles')},...roles.map(id=>({id,label:roleNames[id]}))]},
  stateTerms:{type:'Choice[]',get:()=>[{id:'',label:str('Workbench.UserManagement.AllStates')},...(['Active','Pending','Expired','Ended'] as const).map(id=>({id,label:stateNames[id]}))]},
  nameProblem:{type:'str?',get:({checked,form}:Scope)=>checked?nameError(form):undefined},
  addressProblem:{type:'str?',get:({checked,mode,form,model}:Scope)=>checked&&mode==='register'?addressError(form,model.users):undefined},
  people:{type:'Named[]',note:'承認者に選べる、利用中の人',get:({model}:Scope)=>model.users.filter(x=>x.state==='Active').map(x=>({id:x.id,label:x.name}))},
  neededChoices:{type:'Choice[]',note:'選んだ人数まで。いまの人数がそれを超えるときは、超えた値も示す',get:({named,needed}:Scope)=>[...new Set([...named.map((_,i)=>i+1),Number(needed)])].map(n=>({id:String(n),label:str('Workbench.UserManagement.Needed.Count',{count:n})}))},
  over:{type:'boolean',note:'必要な人数が、選んだ人数を超えているか',get:({named,needed}:Scope)=>!!named.length&&Number(needed)>named.length},
  basisProblem:{type:'str?',get:({checked,basis}:Scope)=>checked&&!basis.trim()?str('Workbench.Shared.Required',{name:str('Workbench.UserManagement.Basis')}):undefined},
  valid:{type:'number',get:({model}:Scope)=>model.approval?.approvers.filter(x=>x.valid).length??0},
  short:{type:'boolean',note:'有効な承認者が、必要な人数に足りないか',get:({model,valid}:Scope)=>!!model.approval&&valid<model.approval.needed},
  written:{type:'boolean',note:'書きかけの入力があるか',get:({mode,form,user,model,people,named,needed,basis}:Scope)=>{
   if(mode==='edit')return !!user&&(form.name!==user.name||form.role!==user.role)
   if(mode==='register')return !!(form.name||form.address||form.role!=='Developer')
   if(mode!=='approvers')return false
   const now=model.approval??{approvers:[],needed:1,basis:''}
   return named.join()!==now.approvers.filter(x=>x.valid&&people.some(y=>y.id===x.id)).map(x=>x.id).join()||needed!==String(now.needed)||basis!==now.basis
  }}
 },
 events:{
  execute:{args:['Command'],returns:'Outcome',note:'登録・編集・期限の更新・取り消し・承認者の指定と、結果の照会の要求。渡す側は、本人の明示の確認と今の権限を確かめ直す。成立したら model を替え、対象か権限が変わっていれば何もせずに Refused と理由を返す。結果が分からなければ Unknown とし、model.requests に加える。編集の間に版が進んで断るときは、理由に、欄を閉じて開き直すと最新の内容から書き直せることを含める'},
  refresh:{returns:'boolean',note:'最新の記録を取り直す要求。取り直せたら true'},
  open:{args:['Reference'],note:'交代・緊急失効・利用終了の画面へ進む要求'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'表示と、選択中の利用者を添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({fresh,selectedId,step,keep,setDisplay}:Methods,to:Methods['display'])=>{if(fresh)keep(selectedId,step);setDisplay(to)}},
  reveal:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,sides,setDisplay}:Methods,side:Methods['display'])=>{if(!narrow&&sides!=='Both'&&sides!==side)setDisplay('Both')}},
  keep:{args:['text','number'],note:'利用者の選択として覚える',run:({arrival,result,setResult,setChosenId,setChosenStep,setTaken,sides,display,setDisplay}:Methods,id:string,step:number)=>{if(sides!==display)setDisplay(sides);setChosenId(id);setChosenStep(step);setTaken(arrival?.turn);if(result&&!result.target)setResult(undefined)}},
  search:{args:['text'],note:'条件を変える。選んでいる利用者は、条件から外れても替えない',run:({selectedId,step,keep,setQuery}:Methods,value:string)=>{keep(selectedId,step);setQuery(value)}},
  filterRole:{args:['text'],run:({selectedId,step,keep,setRoleTerm}:Methods,id:string)=>{keep(selectedId,step);setRoleTerm(id)}},
  filterState:{args:['text'],run:({selectedId,step,keep,setStateTerm}:Methods,id:string)=>{keep(selectedId,step);setStateTerm(id)}},
  clearTerms:{run:({selectedId,step,keep,setQuery,setRoleTerm,setStateTerm}:Methods)=>{keep(selectedId,step);setQuery('');setRoleTerm('');setStateTerm('')}},

  go:{args:['text'],note:'書きかけの入力を確かめた後の移動。先頭の文字で、見方か利用者かを分ける',run:({setMode,setFailure,setView,keep,afterUpdate,children}:Methods,to:string)=>{
   setMode('none');setFailure(undefined)
   if(to.startsWith('view:'))setView(to.slice(5) as View)
   else if(to==='register')afterUpdate(()=>children.Create?.focus())
   else if(to)keep(to,1)
  }},
  move:{args:['text'],note:'入力があれば、失う前に確かめる',run:({written,go,ask}:Methods,to:string)=>{if(written)ask('Discard',{next:to});else go(to)}},
  choose:{args:['text'],run:({mode,selectedId,keep,move}:Methods,id:string)=>{if(id===selectedId&&mode!=='register')keep(id,1);else move(id)}},
  changeView:{args:['text'],run:({view,move}:Methods,id:string)=>{if(id!==view)move('view:'+id)}},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({selectedId,shown,keep,afterUpdate,children}:Methods,to:number)=>{
   keep(selectedId,to>0?1:0)
   if(to<=0)afterUpdate(()=>{const at=shown.findIndex(x=>x.id===selectedId);if(at<0||!children.Users?.focus(at))children.Listing?.focus()})
  }},
  leave:{args:['Reference'],note:'手続きへ移る前に、いまの選択を覚える',run:({selectedId,keep,open}:Methods,to:Reference)=>{keep(selectedId,1);open(to)}},
  openProcedure:{args:['text'],run:({model,open}:Methods,id:string)=>{const x=model.procedures.find(p=>p.id===id);if(x)open({to:x.kind,item:x.user})}},
  begin:{args:['Mode'],run:({model,setSeen,setMode,setChecked,setFailure,setSent,setResult}:Methods,mode:Methods['mode'])=>{setSeen(model.revision);setChecked(false);setSent(undefined);setFailure(undefined);setResult(undefined);setMode(mode)}},
  beginEdit:{run:({user,keep,setForm,begin,afterUpdate,reveal,children}:Methods)=>{
   if(!user)return
   keep(user.id,1);setForm({name:user.name,role:user.role,address:user.address});begin('edit');reveal('Second');afterUpdate(()=>children.Editor?.focus())
  }},
  beginRegister:{run:({selectedId,keep,setForm,begin,afterUpdate,reveal,children}:Methods)=>{keep(selectedId,1);setForm(blank);begin('register');reveal('Second');afterUpdate(()=>children.Editor?.focus())}},
  beginApprovers:{note:'承認できなくなった人は、選択から外して名前を示す',run:({model,people,setUnusable,setNamed,setNeeded,setBasis,begin,afterUpdate,children}:Methods)=>{
   const now=model.approval,able=now?.approvers.filter(x=>x.valid&&people.some(y=>y.id===x.id))??[]
   setUnusable(now?.approvers.filter(x=>!able.includes(x)).map(x=>x.name).join('、')??'')
   setNamed(able.map(x=>x.id));setNeeded(String(now?.needed??1));setBasis(now?.basis??'');begin('approvers');afterUpdate(()=>children.Approvers?.focus())
  }},
  fill:{args:['FormPart','text'],run:({setForm}:Methods,key:keyof Form,value:string)=>setForm(old=>({...old,[key]:value}))},
  namePeople:{args:['text[]'],note:'必要な人数は変えない。黙って減らすと、承認の条件が弱まる',run:({setNamed}:Methods,ids:readonly string[])=>setNamed(ids)},
  chooseNeeded:{args:['text'],run:({setNeeded}:Methods,id:string)=>setNeeded(id)},
  writeBasis:{args:['text'],run:({setBasis}:Methods,value:string)=>setBasis(value)},
  askClose:{run:({written,close,ask}:Methods)=>{if(written)ask('Discard',{next:''});else close()}},
  close:{note:'入力を閉じ、元の内容へ戻る',run:({setMode,setFailure,afterUpdate,reveal,children}:Methods)=>{setMode('none');setFailure(undefined);reveal('Second');afterUpdate(()=>(children.Detail??children.Approvers)?.focus())}},
  submit:{note:'入力を確かめる。役割が変わる登録・編集は、変わるものを示して確かめてから求める',run:({mode,form,model,user,named,over,basis,pending,setChecked,ask,run,close}:Methods)=>{
   if(pending.length)return
   setChecked(true)
   if(mode==='approvers'){if(!over&&(!named.length||basis.trim()))run();return}
   if(nameError(form)||mode==='register'&&addressError(form,model.users))return
   if(mode==='register'){if(form.role==='Developer')run();else ask('ConfirmRegistration',{act:'Register',revision:'',user:'',name:form.name.trim(),address:form.address.trim(),role:form.role});return}
   if(!user)return
   if(form.role!==user.role)ask('ConfirmRole',{user:user.id,name:user.name,from:user.role,to:form.role})
   else if(form.name.trim()===user.name)close()
   else run()
  }},
  run:{note:'確かめた入力で求める。入力の間に権限が変わっていれば、求めない',run:({mode,form,model,user,named,needed,over,basis,seen,execute,keep,close,setSent,setFailure,setResult,afterUpdate,reveal,children}:Methods)=>{
   if(mode==='none'||mode==='edit'&&!user||mode==='approvers'&&over)return
   if(mode==='approvers'?model.role!=='Administrator':!mayHandle(model.role,form.role)||mode==='edit'&&!!user&&!mayHandle(model.role,user.role)){setFailure(changed);return}
   const r=mode==='register'?execute({do:'register',name:form.name.trim(),address:form.address.trim(),role:form.role})
    :mode==='approvers'?execute({do:'nameApprovers',people:named,needed:named.length?Number(needed):0,basis:named.length?basis.trim():'',revision:seen})
    :execute({do:'edit',user:user?.id??'',name:form.name.trim(),role:form.role,revision:seen})
   if(r.status!=='Done'){setSent(r.request);setFailure(r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text);if(r.status==='Unknown'){reveal('Second');afterUpdate(()=>(children.Editor??children.Approvers)?.focus())}return}
   if(r.created)keep(r.created,1)
   setResult({target:mode==='approvers'?'approvers':r.created??user?.id??'',text:r.text});close()
  }},
  finish:{args:['Outcome','text'],note:'詳細から求めた操作の結果を示す',run:({setResult,keep,afterUpdate,reveal,children}:Methods,r:Readonly<{status:string;text:string}>,target:string)=>{
   setResult({target,text:r.status==='Unknown'?str('Workbench.Shared.Unsure'):r.text})
   if(!target)keep('',0)
   reveal(target?'Second':'First');afterUpdate(()=>(target?children.Detail:children.Listing)?.focus())
  }},
  extend:{run:({user,model,pending,execute,finish}:Methods)=>{if(user&&!pending.length)finish(execute({do:'extend',user:user.id,revision:model.revision}),user.id)}},
  askWithdraw:{run:({user,model,ask}:Methods)=>{if(user)ask('ConfirmRegistration',{act:'Withdraw',revision:model.revision,user:user.id,name:user.name,address:user.address,role:user.role})}},
  inquire:{args:['text'],note:'結果が分からない依頼を照会する。いまの入力から出した依頼だけで閉じ、以前の依頼は結果だけを示して入力を残す',run:({execute,mode,made,sent,place,keep,setSent,setFailure,setResult,close,afterUpdate,reveal,children}:Methods,id:string)=>{
   const own=mode!=='none'&&id===sent,at=made.some(x=>x.id===id)?'':place,r=execute({do:'inquire',request:id})
   if(r.status==='Unknown'){if(own)setFailure(str('Workbench.Shared.StillUnsure'));else setResult({target:at,text:str('Workbench.Shared.StillUnsure')});return}
   if(own){
    setSent(undefined)
    if(r.status!=='Done'){setFailure(r.text);reveal('Second');afterUpdate(()=>(children.Editor??children.Approvers)?.focus());return}
    if(r.created)keep(r.created,1)
    setResult({target:r.created??place,text:r.text});close();return
   }
   if(r.created&&mode==='none')keep(r.created,1)
   setResult({target:mode==='none'?r.created??at:at,text:r.text})
   if(mode==='none'){reveal(r.created||at?'Second':'First');afterUpdate(()=>(r.created||at?children.Detail??children.Approvers:children.Listing)?.focus())}
  }},
  detachView:{note:'入力と確認は渡さない',run:({view,selectedId,detach}:Methods)=>detach([{key:'state',value:view},...view==='users'&&selectedId?[{key:'item',value:selectedId}]:[]])},
  update:{run:({refresh:again,place,setResult}:Methods)=>{const ok=again();setResult({target:place,text:ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed')})}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,view,step,children,sides}:Methods)=>(view==='approvers'?children.Approvers:view==='records'?children.History:(narrow?!step:sides==='First')?children.Listing:children.Detail??children.Listing)?.focus()}
 },
 guards:{LeaveGuard:{when:'written',ask:'LeaveWithInput'}},
 asking:{resets:['memoryId']},
 messages:{
  ConfirmRegistration:{key:'K002',note:'管理者か管理担当を登録する前と、初回ログインの前の登録を取り消す前',args:{act:'Act',revision:'text',user:'text',name:'text',address:'text',role:'Role'},events:asked,
   confirm:({model,run,execute,finish,setResult}:Methods,{act,user,revision}:Asked<'ConfirmRegistration'>)=>{
    const now=model.users.find(x=>x.id===user)
    if(act==='Register')run()
    else if(!now||now.state==='Active'||now.state==='Ended'||model.role!=='Administrator')setResult({target:user,text:changed})
    else{const r=execute({do:'withdraw',user:now.id,revision});finish(r,r.status==='Done'?'':now.id)}
   },
   priority:'Normal',composition:confirm(
   choose(equals('args.act','Register'),str('Workbench.UserManagement.Register.Title',{name:bind('args.name')}),str('Workbench.UserManagement.Withdraw.Title',{name:bind('args.name')})),
   choose(equals('args.act','Register'),str('Workbench.UserManagement.Register.Loss',{address:bind('args.address'),role:roleLabel('args.role')}),str('Workbench.UserManagement.Withdraw.Loss',{address:bind('args.address')})),
   choose(equals('args.act','Register'),str('Workbench.UserManagement.Register.Run'),str('Workbench.UserManagement.Withdraw')))},
  ConfirmRole:{key:'K003',note:'利用中の人の役割を変える前',args:{user:'text',name:'text',from:'Role',to:'Role'},events:asked,
   confirm:({model,run,setFailure}:Methods,{user,from}:Asked<'ConfirmRole'>)=>{
    // 確認の間に対象か権限が変わっていれば、操作しない。
    const now=model.users.find(x=>x.id===user)
    if(now?.role===from&&mayHandle(model.role,now.role))run();else setFailure(changed)
   },
   priority:'Normal',composition:confirm(
   str('Workbench.UserManagement.RoleChange.Title',{name:bind('args.name')}),
   str('Workbench.UserManagement.RoleChange.Loss',{from:roleLabel('args.from'),to:roleLabel('args.to')}),
   str('Workbench.UserManagement.RoleChange.Run'),'Primary')},
  Discard:{key:'K004',note:'書きかけの入力を残したまま、閉じるか、別の利用者・見方を選ぶ前。next は選ぼうとした先',args:{next:'text'},events:asked,
   confirm:({go,close}:Methods,{next}:Asked<'Discard'>)=>{if(next)go(next);else close()},
   priority:'Normal',composition:discard(str('Workbench.Shared.DiscardLoss'))},
  LeaveWithInput:{key:'K006',note:'書きかけの入力を残したまま、別の画面・使用先へ移るか、ログアウトする前',args:{purpose:'LeavePurpose'},events:asked,priority:'Normal',composition:leave(str('Workbench.UserManagement.LeaveLoss'))}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow'),panel:{name:'UsersView',value:bind('view')}},slots:{
   title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
   views:[when(ready,{part:'Views',of:'Tabs.Primary',props:{label:str('Workbench.UserManagement.View.Label'),options:views,value:bind('view'),onChange:event('changeView'),panel:'UsersView'}})],
   actions:[frame('Tools',{...row,Gap:'L3'},[back,when(all(ready,reading,equals('view','users'),not(equals('model.role','Developer'))),button('Create',str('Workbench.UserManagement.Register'),event('beginRegister'))),refresh,
    when(all(ready,not('narrow')),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,equals('view','users'),not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.UserManagement.List'),second:str('Workbench.UserManagement.Detail'),value:bind('sides'),onChange:event('show')}})
   ])],
   filter:[when(all(ready,equals('view','users'),any(not('narrow'),equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.UserManagement.Search'),keepClear:true,value:bind('query'),onChange:event('search'),reset:choose('filtered',event('clearTerms')),shown:bind('shown.length'),total:bind('model.users.length')},children:[
    {part:'ByRole',of:'Select.Compact',props:{label:str('Workbench.UserManagement.Role'),value:bind('roleTerm'),options:bind('roleTerms'),onChange:event('filterRole')}},
    {part:'ByState',of:'Select.Compact',props:{label:str('Workbench.UserManagement.State'),value:bind('stateTerm'),options:bind('stateTerms'),onChange:event('filterState')}}
   ]})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:all(ready,equals('view','users')),props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.UserManagement.List'),min:30,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.UserManagement.Detail'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
    {group:[approvers,history],when:ready},
    unread(name)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
/** 管理者の登録を扱えるのは、管理者だけ。管理担当は、管理担当と開発者を扱う。 */
function mayHandle(viewer:Role,role:Role){return viewer==='Administrator'||viewer==='Manager'&&role!=='Administrator'}
/** 管理できると確かめた利用中の管理者が、この人だけか。人数や資格の有無だけでは、続けられると判断しない。 */
function onlyManager(users:readonly User[],user:User){return user.role==='Administrator'&&user.state==='Active'&&!users.some(x=>x.id!==user.id&&x.role==='Administrator'&&x.state==='Active'&&x.manages==='Confirmed')}
/** 表示名の誤り。 */
function nameError(form:Form){return form.name.trim()?undefined:str('Workbench.Shared.Required',{name:str('Workbench.UserManagement.Name')})}
/** 登録アドレスの誤り。 */
function addressError(form:Form,users:readonly User[]){
 const to=form.address.trim().toLowerCase()
 if(!to)return str('Workbench.Shared.Required',{name:str('Workbench.UserManagement.Address.Field')})
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))return str('Workbench.UserManagement.Address.Shape')
 return users.some(x=>x.state!=='Ended'&&x.address.toLowerCase()===to)?str('Workbench.UserManagement.Address.Used'):undefined
}
