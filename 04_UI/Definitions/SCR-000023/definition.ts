import {all,any,bind,choose,equals,event,not,present,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {GettingStartedMethods as Methods,GettingStartedScope as Scope,Status} from '@ui/Workbench/screens/SCR-000023'
const words=(value:Value):Placed=>({value})
/** 連携を確かめられないために、使えるかも分からないときの文。使えないと言い切らない。 */
const unchecked={
 Unlinked:{message:str('Workbench.GettingStarted.NeedsLink'),advice:str('Workbench.GettingStarted.NeedsLinkAdvice')},
 Unknown:{message:str('Workbench.GettingStarted.UncheckedLink'),advice:str('Workbench.GettingStarted.NeedsLinkAdvice')}
} as const
/** 状態ごとの文。取得できないこと・使えないこと・登録がないことを、互いに置き換えない。 */
const situations:Readonly<Record<Status,{kind:'Loading'|'Failure'|'Empty'|'Denied';message:Str;advice?:Str}>>={
 Loading:{kind:'Loading',message:str('Workbench.GettingStarted.Loading')},
 Failure:{kind:'Failure',message:str('Workbench.GettingStarted.Failure'),advice:str('Workbench.GettingStarted.FailureAdvice')},
 NotRegistered:{kind:'Empty',message:str('Workbench.GettingStarted.NotRegistered'),advice:str('Workbench.GettingStarted.NotRegisteredAdvice')},
 NotAvailable:{kind:'Denied',message:str('Workbench.GettingStarted.NotAvailable'),advice:str('Workbench.GettingStarted.NotAvailableAdvice')},
 ManageOnly:{kind:'Denied',message:str('Workbench.GettingStarted.ManageOnly'),advice:str('Workbench.GettingStarted.ManageOnlyAdvice')},
 NoWorkspace:{kind:'Empty',message:str('Workbench.GettingStarted.NoWorkspace'),advice:str('Workbench.GettingStarted.NoWorkspaceAdvice')},
 Lost:{kind:'Denied',message:str('Workbench.GettingStarted.Lost'),advice:str('Workbench.GettingStarted.LostAdvice')},
 Choosing:{kind:'Empty',message:str('Workbench.GettingStarted.Choosing')}
}
const links={Linked:str('Workbench.GettingStarted.Linked'),Unlinked:str('Workbench.GettingStarted.Unlinked'),Unknown:str('Workbench.GettingStarted.LinkUnknown')} as const
const button=(id:string,label:Value,onClick:Value,when?:Test,variant:'Primary'|'Secondary'='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick},children:[words(label)],...(when?{when}:{})})
const status=(...list:readonly Status[]):Test=>any(...list.map(x=>equals('model.status',x)))
export default {
 id:'SCR-000023',
 name:'GettingStarted',
 types:{
  Status:['Loading','Failure','NotRegistered','NotAvailable','ManageOnly','NoWorkspace','Lost','Choosing'],
  Link:['Linked','Unlinked','Unknown'],
  Choice:{id:'text',name:'text'},
  Situation:{message:'str',advice:'str?'},
  Managed:['repositories','workspaces','users','service'],
  Permitted:{repositories:'boolean',workspaces:'boolean',users:'boolean'},
  // link は Gitホストの連携で、連携を求めない単体利用では渡さない。choices は、この本人が使えるリポジトリで、状態が Lost か Choosing のときだけ使う。
  // reason は、本人の操作で作業先がなくなったときの、その結果。
  Model:{status:'Status',link:'Link?',choices:'Choice[]',reason:'text?'}
 },
 properties:{
  model:{type:'Model',note:'作業先を調べた結果'},
  permitted:{type:'Permitted',note:'許可された管理の入口'},
  narrow:{type:'boolean',default:false},
  kind:{type:'StateView.StateKind',get:({model}:Scope)=>situations[model.status].kind},
  situation:{type:'Situation',note:'状態の文。使える登録先がないときは、連携の状態で分ける',get:({model}:Scope)=>model.status==='NotAvailable'&&(model.link==='Unlinked'||model.link==='Unknown')?unchecked[model.link]:situations[model.status]},
  message:{type:'str',get:({situation}:Scope)=>situation.message},
  advice:{type:'str?',get:({situation}:Scope)=>situation.advice},
  linked:{type:'str?',get:({model}:Scope)=>model.link&&links[model.link]},
  choices:{type:'Choice[]',get:({model}:Scope)=>model.status==='Lost'||model.status==='Choosing'?model.choices:[]}
 },
 events:{
  inquire:{note:'作業先をもう一度調べる要求'},
  choose:{args:['text'],note:'使えるリポジトリを選んだ。移れなければ、この画面に残る'},
  manage:{args:['Managed'],note:'許可された管理の画面か、利用可否の画面を開く要求'},
  openProfile:{note:'本人と連携の表示を開く要求'}
 },
 methods:{
  refresh:{note:'調べている間は、重ねて始めない',run:({model,inquire}:Methods)=>{if(model.status!=='Loading')inquire()}},
  focus:{public:true,note:'内容へ焦点を移す。操作した所が消えた後の行き先に使う',run:({children}:Methods)=>children.Body?.focus()},
  resume:{public:true,note:'プロフィールを閉じた後に焦点を戻す。開いた操作があればそこへ、状態が替わって消えていれば内容へ移す',run:({children}:Methods)=>(children.Profile??children.Body)?.focus()}
 },
 composition:{part:'Content',of:'MainContent.Base',props:{heading:true,narrow:bind('narrow')},slots:{
  title:[{part:'Title',of:'Text.HeadingLarge',props:{lines:'Keep'},children:[words(str('Workbench.GettingStarted.Title'))]}],
  children:[{part:'Body',of:'Frame.Primary',appearance:{Container:{HeightMode:'Fill',Scroll:'Vertical',Gap:'L6',PaddingBlock:'L6',PaddingInline:'L2'}},children:[
   {part:'Link',of:'Frame.Primary',when:present('linked'),appearance:{Container:{Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}},children:[
    {part:'LinkName',of:'Text.BodyMedium',props:{role:'Strong'},children:[words(str('Workbench.Profile.Host'))]},
    {part:'LinkState',of:'Text.BodyMedium',children:[words(bind('linked'))]},
    {part:'LinkGuide',of:'Text.BodySmall',props:{tone:'Secondary'},children:[words(str('Workbench.GettingStarted.LinkGuide'))]}
   ]},
   {part:'Situation',of:'Frame.Primary',appearance:{Container:{Align:'Center',Gap:'L6',PaddingBlock:'L9'}},children:[
    // 調べた結果が替わったことを読み上げる。失敗は、中の状態表示が知らせる。
    {part:'Reason',of:'Text.BodyMedium',when:present('model.reason'),props:{role:'Status'},children:[words(bind('model.reason'))]},
    {part:'Told',of:'@Region',props:{role:choose(not(equals('model.status','Failure')),'Status')},children:[
     {part:'State',of:'StateView.Primary',props:{kind:bind('kind'),message:bind('message'),description:bind('advice')}}
    ]},
    {part:'Choices',of:'Frame.Primary',when:present('choices'),props:{role:'Group',label:str('Workbench.GettingStarted.Available')},appearance:{Container:{Align:'Center',Gap:'L3'}},children:[
     {part:'ChoicesTitle',of:'Text.BodyMedium',props:{role:'Strong'},children:[words(str('Workbench.GettingStarted.Available'))]},
     {part:'Choice',of:'Button.Secondary',each:{of:bind('choices'),as:'x',key:bind('x.id')},props:{onClick:event('choose',bind('x.id'))},children:[words(str('Workbench.GettingStarted.Use',{name:bind('x.name')}))]}
    ]},
    {part:'Actions',of:'Frame.Primary',props:{keepClear:true},appearance:{Container:{Direction:'Horizontal',Wrap:true,Justify:'Center',Gap:'L4'}},children:[
     // 連携の状態が替わっても、同じ一つの操作を残す。プロフィールを閉じたときに、焦点が戻る先になる。
     button('Profile',str('Workbench.GettingStarted.OpenProfile'),event('openProfile'),all(present('linked'),status('NotAvailable','ManageOnly','Failure')),'Primary'),
     button('Repositories',str('Workbench.Function.Repositories'),event('manage','repositories'),all('permitted.repositories',status('NotRegistered','NotAvailable','ManageOnly'))),
     button('Workspaces',str('Workbench.Function.Workspaces'),event('manage','workspaces'),all('permitted.workspaces',status('NoWorkspace'))),
     button('Users',str('Workbench.Function.Users'),event('manage','users'),all('permitted.users',status('ManageOnly'))),
     button('Service',str('Workbench.Function.Service'),event('manage','service'),status('NotAvailable','Failure','Lost','ManageOnly')),
     {part:'Again',of:'Button.Secondary',props:{unavailable:equals('model.status','Loading'),onClick:event('refresh')},children:[words(str('Workbench.GettingStarted.Inquire'))]}
    ]}
   ]}
  ]}]
 }}
} satisfies ScreenDefinition
