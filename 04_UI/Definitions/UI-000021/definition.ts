import {all,any,bind,call,choose,concat,equals,event,messageKinds,messages,nodes,not,present,raised,repeat,sequence,str,type Placed,type Str,type Test,type UIDefinition,type Value} from '@crdd/design'
import type {Arrival,Arrived,ChildScreen,CrddWorkbenchMethods as Methods,CrddWorkbenchScope as Scope,Detail,Ending,Leaving,Link,Message,MessageAnswer,Move,Page,Place,Vacancy} from '@ui/Workbench/ui'
import type {Destination} from '@ui/Workbench/screens/SCR-000021'
import type {ExecutionTarget} from '@ui/Workbench/ExecutionMonitor'
// Workbench の機能の一覧。Function Bar・狭い幅のメニュー・現在地・行き先の名前は、すべてこの一つを使う。
export const functions=[
 {id:'summary',label:str('Workbench.Function.Summary')},
 {id:'road',label:str('Workbench.Function.Plan')},
 {id:'topics',label:str('Workbench.Function.Topics')},
 {id:'meet',label:str('Workbench.Function.Meetings')},
 {id:'files',label:str('Workbench.Function.Files')},
 {id:'git',label:str('Workbench.Function.SourceControl')}
] as const
/** 管理の画面。6機能の現在地には含めない。 */
const managements=[
 {id:'repositories',label:str('Workbench.Function.Repositories')},
 {id:'workspaces',label:str('Workbench.Function.Workspaces')},
 {id:'users',label:str('Workbench.Function.Users')},
 {id:'settings',label:str('Workbench.Function.Settings')}
] as const
/** 機能・管理のほかに、名前を示す所。id は行き先を表す値で、表示する文言とは別に持つ。 */
export const places={
 start:str('Workbench.GettingStarted.Title'),
 comparison:str('Workbench.Function.Comparison'),
 homework:str('Workbench.Function.Homework'),
 handover:str('Workbench.Function.Handover'),
 revocation:str('Workbench.Function.Revocation'),
 offboarding:str('Workbench.Function.Offboarding'),
 personal:str('Workbench.Function.Personal'),
 transfer:str('Workbench.Function.Transfer'),
 service:str('Workbench.Function.Service'),
 migration:str('Workbench.Function.Migration'),
 closure:str('Workbench.Function.Closure'),
 profile:str('Workbench.Function.Profile')
} as const
const names=new Map<string,Str>([...[...functions,...managements].map((x):[string,Str]=>[x.id,x.label]),...Object.entries(places)])
const nameOf=(id:string):Str=>names.get(id)??places.start
/** 管理の資格を失ったときに閉じる画面と、要る許可。手続きは、利用者の登録とは別の許可（procedures）で開く。 */
const guarded:Readonly<Partial<Record<Page,(typeof managements)[number]['id']|'procedures'>>>={repositories:'repositories',workspaces:'workspaces',users:'users',settings:'settings',handover:'procedures',revocation:'procedures',offboarding:'procedures',migration:'procedures',closure:'procedures'}
/** 作業先が決まる前にも開ける画面。 */
const anywhere:readonly Page[]=['repositories','workspaces','users','settings','handover','revocation','offboarding','personal','transfer','service','migration','closure']
// Title Bar の中の名前の欄（図柄と選択）を一行に並べる。幅が足りないときは名前が縮む。
const named={Container:{Direction:'Horizontal',Align:'Center',Gap:'L2'}}
/** 図柄と選択の組。狭い幅では図柄を省き、名前の幅を残す。 */
const field=(id:string,icon:string,label:Str,props:Record<string,Value>,...after:readonly Placed[]):Placed=>({
 part:id,of:'Frame.Primary',appearance:named,children:[
  {part:id+'Icon',of:'Icon.Small',props:{icon},when:not('narrow')},
  {part:id+'Select',of:'Select.Plain',props:{label,...props}},
  ...after
 ]
})
/** 答えを受けた確認。表示へ反映する前に続けて届いた、二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Leaving>()
/** 見せ終えたことを伝えた知らせ。表示へ反映する前に続けて届いた、二つ目の終わりを使わない。 */
const settled=new WeakSet<Message>()
/** 共通枠が出す知らせと、画面へ頼む確認の番号。同じ理由・同じ移動でも、もう一度起きたことを見分ける。 */
let told=0
const words=(value:Value):Placed=>({value})
/** 重ねて開く画面の、名前と、置く先の機能。 */
const childScreens={
 CreateTopic:{page:'topics',title:str('Workbench.Topics.Create')},
 CreateMeeting:{page:'meet',title:str('Workbench.Meetings.Create')},
 RegisterRepository:{page:'repositories',title:str('Workbench.RegisterRepository.Title')},
 CreateIsolation:{page:'workspaces',title:str('Workbench.CreateIsolation.Title')},
 MergeWorkspaces:{page:'git',title:str('Workbench.MergeWorkspaces.Title')},
 AddSubmodule:{page:'git',title:str('Workbench.AddSubmodule.Title')},
 SwitchSubmoduleRevision:{page:'git',title:str('Workbench.SwitchSubmoduleRevision.Title')}
} as const
/** 重ねて開く画面がある機能。 */
const childPages:readonly Page[]=Object.values(childScreens).map(x=>x.page)
/** 入力を持つ、重ねる画面が対応する約束と、その答えの行き先。 */
const inputs={supports:['LeaveGuard','ChildGuard'],answers:{decideLeave:event('decideLeave')}}
/** 選ぶだけの、重ねる画面。 */
const choices={supports:['ChildGuard'],answers:{}}
/** いまの画面に重ねる一つの画面。閉じる要求は、画面が入力を確かめてから受ける。閉じると、開いた操作へ焦点が戻る。 */
const childDialog=(id:ChildScreen,of:string,able:Test,{supports,answers}:Readonly<{supports:readonly string[];answers:Record<string,Value>}>,props:Record<string,Value>):Placed=>({
 part:id+'Dialog',of:'Dialog.Primary',when:all(equals('current',childScreens[id].page),equals('opened',id),able),appearance:{Container:{WidthMode:'Fixed',Width:{value:92,unit:'%'},MaxWidth:{value:48,unit:'em'}}},
 props:{title:childScreens[id].title,cancel:event('askCloseChild')},children:[
  {part:id,of,supports,props:{...props,close:event('closeChild'),...answers}}
 ]
})
/** 最初の状態を決める公開入力。 */
type Start=Pick<Scope,'initialProfile'|'initialChild'|'access'|'startPlace'|'current'>
/** 画面の行き先へ移すときの、着いた対象。scope を省くと、これから替わる使用先（home）のものになる。 */
type Landing=Readonly<{page:Page;item:string;part?:string|undefined;home:string;scope?:string|undefined}>
/** 着く前に取得を頼む手続き。each は対象ごとに内容が違い、one は環境に一件だけある。 */
const fetched:Readonly<Partial<Record<Page,'each'|'one'>>>={handover:'each',revocation:'each',offboarding:'each',migration:'one',closure:'one'}
/** 画面が渡す行き先の意味と、置く画面の対応。 */
const pages:Readonly<Record<Link['to'],Page>>={work:'road',topic:'topics',homework:'homework',meeting:'meet',file:'files',change:'git',comparison:'comparison',repository:'repositories',workspace:'workspaces',users:'users',handover:'handover',revocation:'revocation',offboarding:'offboarding',transfer:'transfer',service:'service',migration:'migration',closure:'closure'}
/** コミットの参照先の表示（作業の番号と、続けて試行の番号）を、行き先の対象へ直す。 */
const referenceOf=(text:string):Place=>{const [item,attempt]=text.split(' / ');return {page:'road',item,...(attempt?{part:'attempt:'+attempt}:{})}}
/** 着いた対象を加える。番号は、前に着いた対象より必ず大きくする。画面は、番号の違いだけで新しい到着を見分ける。 */
const arriving=(old:readonly Arrival[],{page,item,part,home,scope}:Landing):readonly Arrival[]=>[...old.filter(x=>x.page!==page),{page,home,turn:Math.max(0,...old.map(x=>x.turn))+1,item,scope,part}]
/** 移る前に内容を頼む手続き。対象ごとに内容が違うものは、対象があるときだけ頼む。 */
const awaitedOf=(page:Page,item?:string):{item:string}|undefined=>{
 const kind=fetched[page]
 return kind==='one'||kind&&item?{item:item??''}:undefined
}
/** 移る先の画面と対象。画面だけを選ぶ移動では、なし。 */
const placeOf=(move:Move,source:Scope['source']):Place|undefined=>{
 if(move.to==='target')return move.place
 const run=move.to==='run'&&source?.status==='Ready'?source.runs.find(x=>x.workspace===move.target.workspace&&x.task.key===move.target.task&&x.attempt.key===move.target.attempt):undefined
 return move.to==='place'?move.place:run?{page:'road',item:run.task.display,part:'attempt:'+run.attempt.display}:undefined
}
/** 移った後の、戻る先の画面。 */
const originsAfter=(old:readonly Page[],move:Move,current:Page,source:Scope['source']):readonly Page[]=>{
 const at=placeOf(move,source)
 if(!at)return []
 return at.page===current||move.to==='place'&&move.stay?old:move.to==='place'&&move.back?old.slice(0,-1):[...old,current]
}
/** 使用先を表す名前。作業先が決まる前は空にする。 */
const homeOf=(access:Scope['access'])=>access.stage==='Work'?access.repository.id+'/'+access.workspace.id:''
/** 着いた対象が、いまの使用先のものか。使用先と一緒に移ったものは、着くまで scope を持たない。 */
const here=(x:Arrival,access:Scope['access'])=>x.scope===undefined?x.home===homeOf(access):x.scope===access.scope
/** いまの使用先の、着いた対象だけを残し、使用先の番号を付ける。後で同じ作業領域へ戻っても、前の対象を使わない。 */
const heldIn=(old:readonly Arrival[],access:Scope['access']):readonly Arrival[]=>old.filter(x=>here(x,access)).map(x=>({...x,scope:access.scope}))
/** 使用先も替わる移動の、着く先。 */
const elsewhere=(move:Move,access:Scope['access'])=>move.to==='target'||move.to==='history'?move.target:move.to==='run'&&access.stage==='Work'&&move.target.workspace!==access.workspace.id?{repository:access.repository.id,workspace:move.target.workspace}:undefined
/** 着く画面と対象。履歴の移動では、項目に残した所。 */
const landing=(move:Move,source:Scope['source'])=>move.to==='history'?move.place:placeOf(move,source)
/** 移動の対象を、画面へ渡す着いた対象に加える。対象のない履歴の項目へ戻るときは、後から着いた対象を残さない。 */
const arrivedAt=(old:readonly Arrival[],move:Move,access:Scope['access'],source:Scope['source']):readonly Arrival[]=>{
 const at=landing(move,source),held=heldIn(old,access),kept=move.to==='history'&&at?held.filter(x=>x.page!==at.page):held,other=elsewhere(move,access)
 return at?.item===undefined?kept:arriving(kept,{page:at.page,item:at.item,part:at.part,...(other?{home:other.repository+'/'+(other.workspace??'')}:{home:homeOf(access),scope:access.scope})})
}
/** 受け付けられた移動の後の、覚えておく値。どれも移る前の値と移動だけから決まる。 */
type BeforeMove=Pick<Scope,'access'|'source'|'origins'|'current'|'previous'|'visit'|'child'>&{readonly vacant:boolean}
const afterMove=(move:Move,{access,source,origins,current,previous,visit,child,vacant}:BeforeMove)=>{
 const at=landing(move,source),
  to=move.to==='page'?pageOf(move.id):at?.page,
  other=elsewhere(move,access)
 return {
  // 重ねた画面は、別の画面へ移る間は、断られたときのために残す。前に離れた画面のものと、同じ画面の別の対象へ移るときのものは外す。
  closes:!!child&&(childScreens[child].page!==current||at?.page===current),
  previous:vacant?previous:current,
  // 受け付けた後に断られて元の画面に残ったときのために、移る前の戻る先も残す。
  trail:{from:current,before:origins,after:originsAfter(origins,move,current,source),...(to?{to}:{})},
  // 同じ使用先の、同じ画面の別の対象へ移るときも、画面を置き直す。破棄に同意した入力を残さず、着いた所へ焦点を移す。選択・位置は覚えている。使用先も替わるときは、替わった時に置き直る。
  visit:(at?.item||move.to==='history')&&at?.page===current&&!other?visit+1:visit
 }
}
/** ソース管理に着いたとき、最初に選ぶ対象。 */
const landingOf=({item,part}:Pick<Arrived,'item'|'part'>)=>part==='tree'?{}:part?.startsWith('file:')?{group:part==='file:index'?'index' as const:'changes' as const,path:item}:{commit:item}
const working=equals('access.stage','Work')
/** 帯と管理の入口の id から、現在地。 */
const pageOf=(id:string):Page|undefined=>[...functions.map(x=>x.id),...anywhere,'comparison' as const,'homework' as const,'start' as const].find(x=>x===id)
/** 管理の画面を置く条件。作業先が決まる前にも開ける。 */
const managed=(id:(typeof managements)[number]['id'],model='placesModel')=>all(equals('current',id),'permitted.'+id,present(model))
/** 手続きの画面を置く条件。着いた対象と違う内容は、届くまで示さない。 */
const procedure=(id:'handover'|'revocation'|'offboarding'|'migration'|'closure')=>all(equals('current',id),'permitted.procedures',present(id+'Model'),'matched')
/** 再確立の一段を置く条件。 */
const recovery=(part:string,model:string)=>all(equals('access.stage','Recovery'),equals('access.part',part),present(model))
/** 本人を確かめ、共通枠を出す段階。 */
const entered=any(equals('access.stage','Start'),equals('access.stage','Work'))
export default {
 id:'UI-000021',
 namespace:'Workbench',
 inherits:'UI-000024',
 defaultLocale:'ja-JP',
 name:'CrddWorkbench',
 surface:{brand:bind('brand.id'),theme:bind('theme'),narrow:bind('narrow'),locale:bind('locale')},
 interfaces:{
  LeaveGuard:{
   note:'未保存の入力を持つ画面が、離れる前の確認に対応する約束。閲覧だけの画面は対応しない。対応する画面の配置には supports に書く。確認の対象は、そこから決まる',
   methods:{
    unsaved:{returns:'boolean',note:'未保存の入力があるか'},
    confirmLeave:{args:['text','LeavePurpose'],note:'失う内容と、続けると行う操作（目的）を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える'}
   },
   events:{
    decideLeave:{args:['text','boolean'],note:'confirmLeave への答え。番号は、頼まれたときに受け取ったもの。true なら、ほかに確かめる画面がなければ待っていた移動を続け、false なら移動の全体を取り消す。移動が成立するまで、画面は入力を消さない'}
   }
  },
  ChildGuard:{
   note:'いまの画面に重ねて開く画面が、閉じる要求に対応する約束。重ねる画面は、必ず対応する',
   methods:{requestClose:{note:'閉じてよいかを利用者に確かめ、よければ close で答える'}},
   events:{close:{note:'重ねた画面を閉じてよい'}}
  }
 },
 types:{
  WorkbenchFunction:functions.map(f=>f.id),
  Page:['start',...functions.map(f=>f.id),...managements.map(m=>m.id),'comparison','homework','handover','revocation','offboarding','personal','transfer','service','migration','closure'],
  WorkspaceKind:['Direct','Isolation'],
  Workspace:{id:'text',name:'text',kind:'WorkspaceKind'},
  Choice:{id:'text',name:'text'},
  Access:[
   {stage:['SignIn'],session:'text',scope:'text',signIn:'SignIn.Model'},
   {stage:['Start'],session:'text',scope:'text',start:'GettingStarted.Model'},
   {stage:['Work'],session:'text',scope:'text',repository:'Choice',workspace:'Workspace'},
   {stage:['Recovery'],session:'text',scope:'text',part:'RecoveryPart'}
  ],
  RecoveryPart:['Request','Approval','Acceptance'],
  // procedures は、交代・緊急失効・利用終了・移行・閉鎖。管理者だけが持つ。
  Permitted:{repositories:'boolean',workspaces:'boolean',users:'boolean',settings:'boolean',procedures:'boolean'},
  // workspace を省くと、組み込む側が確かめて決める。
  Target:{repository:'text',workspace:'text?'},
  // place は、使用先を替えた後に見せる部分。
  Move:[
   {to:['page'],id:'text'},{to:['target'],target:'Target',place:'Place?'},{to:['run'],target:'ExecutionMonitor.ExecutionTarget'},
   // place と target は、履歴の項目に残した画面・対象と使用先。
   {to:['history'],id:'text',place:'Place?',target:'Target?'},{to:['signOut']},
   // 画面の中の参照と、元の画面へ戻る操作（back）。
   // stay は、戻る先を変えない切替（トピックの一覧と宿題）。
   {to:['place'],place:'Place',back:'boolean?',stay:'boolean?'}
  ],
  // item は対象の番号、part はその中で見せる部分。部分の名前は、行き先の画面が決める。
  Place:{page:'Page',item:'text?',part:'text?'},
  // 画面が渡す行き先。意味で書き、置く画面はこの定義が決める。
  LinkTo:['work','topic','homework','meeting','file','change','comparison','repository','workspace','users','handover','revocation','offboarding','transfer','service','migration','closure'],
  Link:{to:'LinkTo',item:'text?',part:'text?'},
  // home は使用先（リポジトリと作業領域）、scope は着いたときの使用先の番号。使用先と一緒に移ったものは、着くまで scope を省く。
  // turn は着くたびに増える番号。画面は、番号が変わったときだけ、渡された対象を選び直す。
  Arrival:{page:'Page',home:'text',scope:'text?',turn:'number',item:'text',part:'text?'},
  Arrived:{turn:'number',item:'text',part:'text?'},
  // 画面の確認を待っている移動。turn は確認ごとの番号、place はいま確かめている画面、agreed は破棄に同意を得た画面。
  LeavePurpose:['Move','SignOut'],
  // from から to へ移る前と後の、戻る先の画面。to は、移った先が分からないときは省く。
  Trail:{from:'Page',before:'Page[]',to:'Page?',after:'Page[]'},
  Leaving:{move:'Move',turn:'text',place:'text',agreed:'text[]'},
  // いまの画面に重ねて開く画面と、その対象。
  ChildScreen:Object.keys(childScreens) as (keyof typeof childScreens)[],
  SourcePosition:{repository:'text',position:'SourceControl.Position'},
  Vacancy:{kind:'StateView.StateKind',message:'str',advice:'str?'},
  Return:{id:'text',label:'str'},
  Managing:{id:'text',icon:'IconKey',label:'str'},
  Brand:{id:'text',themes:'Choice[]'},
  Detail:{key:'text',value:'text'},
  Ending:['closed','elapsed']
 },
 properties:{
  access:{type:'Access',note:'いまの段階。SignIn は共有環境の本人確認の前、Start は本人は確かめたが作業先が決まっていない間、Work は使用先を確かめた後、Recovery は管理権限の再確立だけに使う限定した入口。session は、本人を確かめるたびに新しくする番号。scope は、本人か使用先が替わるたびに新しくする番号で、同じ使用先へ戻っても使い回さない'},
  profile:{type:'Profile.Model?',note:'確かめた本人。SignIn では使わない'},
  permitted:{type:'Permitted',note:'許可された管理の入口。許可のないものは、入口を出さず、開いていた内容を閉じる'},
  current:{type:'Page',default:'summary',note:'現在地。Work では機能か管理、Start では start か管理。機能ごとに、置く画面を composition の when で決める'},
  startPlace:{type:'Place?',note:'最初に見せる対象。別に開いた表示と、行き先を明示した入口が使う'},
  arrivals:{type:'Arrival[]',state:true,initial:({access,startPlace:at}:Start):readonly Arrival[]=>access.stage==='Work'&&at?.item?[{page:at.page,home:homeOf(access),scope:access.scope,turn:0,item:at.item,...(at.part?{part:at.part}:{})}]:[],resets:['access.session','access.stage'],note:'参照・実行モニターから着いた対象。画面ごとに、最後の一つを持つ。使用先が替わったら、前の使用先のものは使わない'},
  visit:{type:'number',state:true,default:0,note:'同じ画面の別の対象へ移った回数。替わると、置いている画面を作り直す'},
  arrived:{type:'Arrived?',note:'現在地の画面へ渡す、着いた対象',get:({arrivals,access,current}:Scope)=>arrivals.find(x=>x.page===current&&here(x,access))},
  trail:{type:'Trail?',state:true,resets:['access.scope','access.stage'],note:'最後に頼んだ移動の、前と後の戻る先。受け付けられた後に断られ、元の画面に残ったときは、前の戻る先を使う'},
  origins:{type:'Page[]',note:'参照をたどる前の画面。戻る操作で、後ろから順に使う',get:({trail,current}:Scope)=>!trail?[]:trail.to===current?trail.after:trail.from===current?trail.before:[]},
  origin:{type:'str?',note:'戻る操作の文言。参照から着いたときだけ示す',get:({origins}:Scope)=>{const id=origins.at(-1);return id&&str('Workbench.Shell.Return',{name:nameOf(id)})}},
  memoryId:{type:'text',note:'画面が選択・条件・位置を覚える名前。本人か使用先が替わると変わる',get:({access,current}:Scope)=>access.scope+' '+current},
  summaryModel:{type:'Summary.Model?',note:'サマリーの対象。サマリーを開くときだけ渡す。取得中も、その状態（status）で渡す'},
  workModel:{type:'PlanAndWork.Model?',note:'計画と作業の対象。計画と作業を開くときだけ渡す。取得中も、その状態（status）で渡す'},
  filesModel:{type:'Files.Model?',note:'ファイルの対象。ファイルを開くときだけ渡す。取得中も、その状態（status）で渡す'},
  recordsModel:{type:'Topics.Model?',note:'トピック・宿題・会議の対象。三つのどれかを開くときに、同じ記録を渡す。取得中も、その状態（status）で渡す'},
  placesModel:{type:'RepositoryManagement.Model?',note:'リポジトリと作業領域の記録。二つの管理を開くときと、ソース管理から取り込むときに渡す。取得中も、その状態（status）で渡す'},
  usersModel:{type:'UserManagement.Model?',note:'利用者と管理の記録。ユーザー管理を開くときに、管理の資格を確かめた本人にだけ渡す'},
  settingsModel:{type:'Settings.Model?',note:'使用中のリポジトリの設定。設定を開くときに渡す。取得中も、その状態（status）で渡す'},
  comparisonModel:{type:'ProjectComparison.Model?',note:'本人が読める案件の、時点ごとの値。サマリーから比較を開くときに渡す'},
  handoverModel:{type:'AdministratorHandover.Model?',note:'一件の交代。管理の資格を確かめた本人にだけ渡す'},
  revocationModel:{type:'EmergencyRevocation.Model?',note:'一件の緊急失効。指示できると確かめた本人にだけ渡す'},
  offboardingModel:{type:'UserOffboarding.Model?',note:'一人の利用終了。管理の資格を確かめた本人にだけ渡す'},
  personalModel:{type:'DataAndAiUse.Model?',note:'本人の情報の使われ方。本人にだけ渡す'},
  transferModel:{type:'ExternalTransfer.Model?',note:'本人が扱える外部送信。秘密の値は渡さない'},
  serviceModel:{type:'ServiceAvailability.Model?',note:'利用可否と停止の影響。管理範囲は、管理の資格を確かめた本人にだけ渡す'},
  migrationModel:{type:'MigrationReview.Model?',note:'移行の照合。管理の資格を確かめた本人にだけ渡す'},
  closureModel:{type:'ClosureHandover.Model?',note:'共有環境の閉鎖。管理の資格を確かめた本人にだけ渡す'},
  recoveryRequestModel:{type:'RecoveryRequest.Model?',note:'管理権限の再確立の申請。Recovery の Request で渡す'},
  recoveryApprovalModel:{type:'RecoveryApproval.Model?',note:'再確立の承認。Recovery の Approval で、前もって指定された承認者にだけ渡す'},
  recoveryAcceptanceModel:{type:'RecoveryAcceptance.Model?',note:'再確立の引き受け。Recovery の Acceptance で、承認された本人にだけ渡す'},
  using:{type:'RepositoryManagement.Current?',note:'使用先。作業先が決まる前は省く',get:({access}:Scope)=>access.stage==='Work'?{repository:access.repository.id,workspace:access.workspace.id}:undefined},
  repositories:{type:'Choice[]',default:[],note:'この本人が使えるリポジトリ。使用中のものを含む'},
  workspaces:{type:'Workspace[]',default:[],note:'使用中のリポジトリの作業領域'},
  source:{type:'ExecutionMonitor.ExecutionSource?',note:'実行の一覧。Work のときだけ渡す'},
  monitorNote:'text?',
  sourceModel:{type:'SourceControl.Model?',note:'ソース管理の対象。ソース管理を開くときだけ渡す。まだ取得していない間も、その状態（status）で渡す'},
  sourceView:{type:'SourceControl.View?',note:'ソース管理の最初の表示。省くと、画面の標準の表示から始める'},
  sourcePosition:{type:'SourcePosition?',note:'ソース管理で最初に選ぶ対象と、それがあるリポジトリ。別に開いた表示が、元の位置から始めるために使う'},
  startPosition:{type:'SourceControl.Position?',note:'いまの使用先で使える、最初に選ぶ対象。参照から着いたコミットか、変更のあるファイル（part が file:まとまり）を先に使う。作業領域の番号はリポジトリをまたいで重なるため、リポジトリも照らす',get:({access,arrived,sourcePosition:at}:Scope)=>access.stage!=='Work'?undefined:arrived?{workspace:access.workspace.id,...landingOf(arrived)}:at?.repository===access.repository.id?at.position:undefined},
  startView:{type:'SourceControl.View?',note:'ソース管理の最初の表示。コミットを指して着いたときは履歴、ファイルを指して着いたときは作業ツリーから始める',get:({arrived,sourceView}:Scope)=>!arrived?sourceView:'commit' in landingOf(arrived)?'log':'tree'},
  sourceMemoryId:{type:'text',note:'ソース管理が選択を覚える名前。別のコミットを指して着くたびに替わり、そのコミットから始める',get:({memoryId,arrived}:Scope)=>memoryId+(arrived?' '+arrived.turn:'')},
  requests:{type:'Message[]',default:[],note:'共通の位置で見せる知らせ。番号は一件ごとに決め、別の知らせに使い回さない。着いた順に、見せるために要る値だけを持つ。scope には、起きたときの access.scope を入れる。どの結果でどの知らせを選ぶかは、渡す側が決める'},
  narrow:{type:'boolean',condition:'Narrow'},
  mark:{type:'BrandAsset',condition:'Brand',note:'入口の帯に置くロゴ'},
  brand:{type:'Brand',note:'ブランドと、選べる外観'},initialTheme:'text',
  locale:{type:'text?',note:'文言のロケール。省くと、置いた場所のロケールを使う'},
  chosenTheme:{type:'text?',state:true,note:'利用者が選んだ外観。選ぶ前は、起動時の外観（initialTheme）を使う'},
  pending:{type:'Leaving?',state:true,resets:['current','access.scope','access.stage'],note:'画面の確認を待っている移動'},
  refused:{type:'Message?',state:true,resets:['current','access.scope','access.stage'],note:'共通枠の移動を断られた理由の知らせ'},
  initialChild:{type:'ChildScreen?',note:'画面を重ねて開いて始めるときの、その画面。置く先の機能を開いたときだけ使う'},
  child:{type:'ChildScreen?',state:true,initial:({initialChild,access,current}:Start)=>access.stage!=='SignIn'&&access.stage!=='Recovery'&&childPages.includes(current)&&initialChild&&childScreens[initialChild].page===current?initialChild:undefined,note:'いまの画面に重ねて開いている画面。現在地か使用先が実際に替わるまで見せる。受け付けた移動が後から断られたら、入力と一緒に残る。最初の指定（initialChild）へは戻さない'},
  childItem:{type:'text?',state:true,note:'重ねた画面が扱う対象'},
  childScope:{type:'text',state:true,initial:({access}:Start)=>access.scope,note:'重ねた画面を開いたときの、使用先の番号'},
  opened:{type:'ChildScreen?',note:'いま見せる、重ねた画面。本人か使用先が替わったら、前の使用先で開いたものは見せない',get:({child,childScope,access}:Scope)=>childScope===access.scope?child:undefined},
  childRepository:{type:'text',note:'作業領域を加えるリポジトリ。指定がなければ、使用中のもの',get:({childItem,using,placesModel}:Scope)=>childItem??using?.repository??placesModel?.repositories[0]?.id??''},
  childName:{type:'text',note:'版を切り替える子',get:({childItem,sourceModel}:Scope)=>childItem??sourceModel?.subs[0]?.name??''},
  previous:{type:'Page?',state:true,resets:['access.scope','access.stage'],note:'最後に頼んで離れた、画面のある所。画面のない行き先から戻るために使う'},
  initialProfile:{type:'boolean',default:false,note:'プロフィールを開いて始めるか。外部の画面で連携を終えて戻ったときに使い、開いた後は外す'},
  profileOpen:{type:'boolean',state:true,initial:({initialProfile}:Start)=>initialProfile,resets:['access.session'],note:'プロフィールを開いているか'},
  signOutFailure:{type:'text?',state:true,resets:['access.session'],note:'ログアウトできなかった理由'},
  signingOut:{type:'boolean',default:false,note:'ログアウトの結果を待っているか'},
  signOutProblem:{type:'text?',note:'受け付けた後に分かった、ログアウトできなかった理由。次の要求を受けたら外す'},
  signOutReason:{type:'text?',get:({signingOut,signOutFailure,signOutProblem}:Scope)=>signingOut?undefined:signOutFailure??signOutProblem},
  risk:{type:'boolean',state:true,default:false,note:'プロフィールを開いたときに、未保存の入力があったか'},
  entering:{type:'boolean',state:true,default:false,note:'移ると消える操作から移動したか。移った先の内容へ焦点を移す。帯や使用先の欄から移ったときは、焦点をその場に残す'},
  firstScope:{type:'text',state:true,initial:({access}:Start)=>access.scope,note:'開いたときの組の番号'},
  settledIn:{type:'boolean',state:true,default:false,resets:['access.stage'],note:'いまの段階になってから、利用者が移動を求めたか'},
  landing:{type:'boolean',note:'現れた画面へ、焦点を移すか。移ると消える操作から移ったときと、外から段階が替わったとき（作業先が決まって自動で進んだときを含む）に移し、開いた直後は移さない',get:({entering,settledIn,access,firstScope}:Scope)=>entering||!settledIn&&access.scope!==firstScope},
  profileInside:{type:'boolean',state:true,initial:({initialProfile}:Start)=>initialProfile,resets:['access.session'],note:'プロフィールを、帯の操作ではなく、内容の中の操作から開いたか。開いて始めたときも含む。状態や段階が替わると、その操作は消える'},
  ended:{type:'text[]',state:true,default:[],note:'見せ終えたことを伝えた知らせの番号。渡す側が一覧から外す前に、もう一度見せたり伝えたりしない'},
  told:{type:'Message[]',note:'いまの本人と使用先の、まだ見せ終えていない知らせ。別の番号の知らせは、同じ使用先へ戻っても見せない',get:({requests,refused,access,ended}:Scope)=>[...refused?[refused]:[],...requests].filter(x=>x.args.scope===access.scope&&!ended.includes(x.id))},
  themes:{type:'Choice[]',get:({brand}:Scope)=>brand.themes},
  name:{type:'str',get:({current}:Scope)=>nameOf(current),note:'現在地の名前'},
  functionId:{type:'text',get:({current}:Scope)=>current==='homework'?'topics':current,note:'左の機能の現在地。宿題は、トピックの中の表示として扱う'},
  theme:{type:'text',get:({chosenTheme,initialTheme}:Scope)=>chosenTheme??initialTheme},
  themeName:{type:'text',get:({themes,theme}:Scope)=>themes.find(x=>x.id===theme)?.name??theme},
  monitored:{note:'実行モニターに並べる作業領域',get:({workspaces}:Scope)=>workspaces.map(x=>({key:x.id,name:x.name}))},
  matched:{type:'boolean',note:'手続きの内容が、着いた対象のものか。対象を示さずに開いたときと、手続きでない画面では、いつも真',get:({current,arrived,handoverModel,revocationModel,offboardingModel}:Scope)=>{
   if(current!=='handover'&&current!=='revocation'&&current!=='offboarding')return true
   const item=arrived?.item
   if(!item)return true
   if(current==='handover')return !!handoverModel&&[handoverModel.id,handoverModel.from.id].includes(item)
   if(current==='offboarding')return !!offboardingModel&&[offboardingModel.id,offboardingModel.user.id].includes(item)
   return revocationModel?.requested===item
  }},
  vacancy:{type:'Vacancy?',note:'現在地の内容をまだ示せないときに、代わりに示すこと',get:({access,current,permitted,sourceModel,summaryModel,workModel,filesModel,recordsModel,placesModel,usersModel,settingsModel,comparisonModel,handoverModel,revocationModel,offboardingModel,personalModel,transferModel,serviceModel,migrationModel,closureModel,matched,name}:Scope):Vacancy|undefined=>{
   if(access.stage==='SignIn'||access.stage==='Recovery')return
   const management=guarded[current]
   if(management&&!permitted[management])return {kind:'Denied',message:str('Workbench.Shell.Closed',{name}),advice:access.stage==='Start'?str('Workbench.Shell.ClosedStart'):str('Workbench.Shell.ClosedAdvice')}
   const models:Partial<Record<Page,unknown>>={git:sourceModel,summary:summaryModel,road:workModel,files:filesModel,topics:recordsModel,homework:recordsModel,meet:recordsModel,repositories:placesModel,workspaces:placesModel,users:usersModel,settings:settingsModel,comparison:comparisonModel,handover:handoverModel,revocation:revocationModel,offboarding:offboardingModel,personal:personalModel,transfer:transferModel,service:serviceModel,migration:migrationModel,closure:closureModel}
   // 設定はリポジトリごとに決まるため、作業先を選ぶまで示せない。前の使用先の内容が残っていても使わない。
   if(access.stage==='Start'&&current==='settings')return {kind:'Unselected',message:str('Workbench.Shell.NeedsTarget',{name}),advice:str('Workbench.Shell.NeedsTargetAdvice')}
   if(access.stage==='Start'&&(!anywhere.includes(current)||models[current]&&matched))return
   return models[current]&&matched?undefined:{kind:'Loading',message:str('Workbench.Shell.NotReady',{name})}
  }},
  allowedHere:{type:'boolean',state:true,initial:({current,permitted}:Pick<Scope,'current'|'permitted'>)=>{const to=guarded[current];return !!to&&permitted[to]},resets:['current'],note:'いまの管理の画面に着いたとき、開く資格があったか'},
  closed:{type:'boolean',note:'開いている間に、管理の資格がなくなったか。閉じた内容の代わりに現れた案内へ、焦点を移す',get:({current,permitted,allowedHere}:Scope)=>{const to=guarded[current];return allowedHere&&!!to&&!permitted[to]}},
  managing:{type:'Managing[]',note:'帯の下に置く、許可された管理の入口。リポジトリと作業領域の管理は、使用先の欄と利用開始から開く',get:({permitted}:Scope)=>[
   ...permitted.users?[{id:'users',icon:'users' as const,label:nameOf('users')}]:[],
   ...permitted.settings?[{id:'settings',icon:'settings' as const,label:nameOf('settings')}]:[]
  ]},
  back:{type:'Return?',note:'内容を示せない行き先から戻る所。前にいた所が分からないか、資格がなくなって閉じていれば、作業の最初の画面にする',get:({access,current,previous,permitted}:Scope)=>{
   // 前にいた所も、資格がなくなって閉じていれば戻さない。
   const open=(id:Page)=>{const management=guarded[id];return id!==current&&(!management||permitted[management])},id=access.stage==='Start'?'start':previous&&open(previous)?previous:'summary'
   return open(id)?{id,label:str('Workbench.Shell.Return',{name:nameOf(id)})}:undefined
  }}
 },
 events:{
  signIn:{note:'外部のログインを始める要求。始め直したときは、前の答えを使わない'},
  inquireTargets:{note:'使える作業先を、もう一度調べる要求'},
  checkTarget:{args:['Target'],returns:'text?',note:'使用先を替えられるかの事前の確認。手元で分かる範囲ですぐに答え、替えずに、替えられない理由だけを返す。正式な確認は changeTarget・openTarget で行う'},
  changeTarget:{args:['Target'],returns:'text?',note:'使用先の変更。権限・対象・選択をもう一度確かめ、成立したときだけ access・current・置く画面の対象・履歴を一緒に替える。替えなければ理由を返す。受け付けた後に断るときは、requests の知らせで伝える。断るまで、元の画面と、重ねた画面の入力は残る'},
  moveTo:{args:['text'],returns:'text?',note:'機能・管理の画面への遷移を、行き先の id で頼む。移れば何も返さず、現在地（current）を替えるかこの UI を外す。すぐに断るなら理由を返し、受け付けた後に断るなら requests の知らせで伝える。いまと同じ画面の別の対象へ移るときは、現在地が替わらないため、断る理由をその場で返す'},
  refresh:{args:['Page'],returns:'boolean',note:'開いている画面の値を取り直す要求。取り直せたら true。false のときは、渡している値を変えない'},
  openTarget:{args:['ExecutionMonitor.ExecutionTarget'],returns:'text?',note:'選んだ実行の画面への遷移を頼む。別の作業領域の実行なら、使用先も一緒に替える。答え方は moveTo と同じ'},
  resume:{args:['text'],returns:'text?',note:'travel で頼まれた履歴の項目へ移る要求。確認の後に一度だけ届く。項目の対象の内容（ファイル・手続き）も取り直して渡す。取得できないときも、その対象の番号と、取得できない状態で渡す。答え方は moveTo と同じ'},
  signOut:{returns:'text?',note:'ログアウトの要求。成立したら access を SignIn に替え、前の本人の履歴を使わない。すぐに断るなら理由を返す。待つ間は signingOut、受け付けた後の失敗は signOutProblem で渡す'},
  connectHost:{returns:'text?',note:'Gitホストの連携を始める要求。始められない理由だけを返す。始めた後の結果は profile.link で渡す'},
  disconnectHost:{returns:'text?',note:'Gitホストの連携を外す要求。始められない理由だけを返す。始めた後の結果は profile.link で渡す。使用中の対象を使えなくなったら、access を Start に替える'},
  executeSource:{args:['SourceControl.Command'],returns:'boolean',note:'ソース管理の操作の要求。反映まで確かめられたときだけ true を返す。受け付けただけ・断られた・結果が分からないときは false を返す'},
  executeWork:{args:['PlanAndWork.Command'],returns:'PlanAndWork.Outcome',note:'計画と作業の、実行・回答・受入・作成・編集・期限の要求。答え方は、計画と作業の execute と同じ'},
  executeRecords:{args:['Topics.Command'],returns:'Topics.Outcome',note:'トピック・宿題・会議の、作成・編集・記録・報告・確認・完了・削除と、結果の照会の要求。答え方は、トピックの execute と同じ'},
  readFile:{args:['text'],note:'ファイルの内容の取得を頼む。答えは filesModel で渡す'},
  readFolder:{args:['text'],note:'一つのフォルダーの、残りの項目の取得を頼む'},
  openExternal:{args:['text'],returns:'boolean',note:'作業領域の外の所在を、別に開く要求。開けたら true'},
  operateSource:{args:['SourceControl.Operation'],returns:'SourceControl.Outcome',note:'相手・ほかの作業領域・子に関わる操作と、結果の照会の要求。答え方は、ソース管理の operate と同じ。プッシュが相手に届いたと確かめたら、requests に知らせを加える'},
  compareSource:{args:['text','text'],returns:'MergeWorkspaces.Comparison',note:'取り込み元と先の確定版を照合する要求。何も変えない'},
  executeUsers:{args:['UserManagement.Command'],returns:'UserManagement.Outcome',note:'利用者の登録・編集・期限・取り消しと、承認者の指定、結果の照会の要求。答え方は、ユーザー管理の execute と同じ。本人の役割が変わったら、permitted も一緒に替える'},
  executeSettings:{args:['Settings.Command'],returns:'Settings.Outcome',note:'設定の保存と、結果の照会の要求。答え方は、設定の execute と同じ'},
  executeHandover:{args:['AdministratorHandover.Command'],returns:'AdministratorHandover.Outcome',note:'後任の指定・確認・前任の解除と、結果の照会の要求。本人の役割が外れたら、permitted も一緒に替える'},
  executeRevocation:{args:['EmergencyRevocation.Command'],returns:'EmergencyRevocation.Outcome',note:'緊急失効と反映の確認、結果の照会の要求。本人が対象なら、access を SignIn に替える'},
  executeOffboarding:{args:['UserOffboarding.Command'],returns:'UserOffboarding.Outcome',note:'利用終了と引き渡し、結果の照会の要求'},
  executePersonal:{args:['DataAndAiUse.Command'],returns:'DataAndAiUse.Outcome',note:'許可の変更と、訂正・削除の依頼、結果の照会の要求'},
  executeTransfer:{args:['ExternalTransfer.Command'],returns:'ExternalTransfer.Outcome',note:'外部への送信と、結果の照会の要求'},
  executeMigration:{args:['MigrationReview.Command'],returns:'MigrationReview.Outcome',note:'移行の照合と、結果の照会の要求'},
  executeClosure:{args:['ClosureHandover.Command'],returns:'ClosureHandover.Outcome',note:'閉鎖の確認・引き渡し・完了と、結果の照会の要求'},
  readProcedure:{args:['Page','text'],note:'手続きの画面へ、対象（利用者か手続きの番号）を指して移る前に、その内容の取得を頼む。組み込む側は、この対象をいま作った履歴の項目に残し、travel で添える。答えは、その画面の対象で渡す。取得できないときも、頼まれた対象の番号と、取得できない状態で渡す'},
  executeRecoveryRequest:{args:['RecoveryRequest.Command'],returns:'RecoveryRequest.Outcome',note:'再確立の申請・取り下げと、結果の照会の要求'},
  executeRecoveryApproval:{args:['RecoveryApproval.Command'],returns:'RecoveryApproval.Outcome',note:'再確立の承認・却下と、結果の照会の要求'},
  executeRecoveryAcceptance:{args:['RecoveryAcceptance.Command'],returns:'RecoveryAcceptance.Outcome',note:'引き受けと確認、結果の照会の要求'},
  refreshRecovery:{args:['RecoveryPart'],returns:'boolean',note:'再確立の内容を取り直す要求。取り直せたら true'},
  enterRecovery:{args:['RecoveryPart'],note:'再確立の、次の段へ進む要求。本人と段を確かめ直して、access を替える'},
  leaveRecovery:{note:'引き受けを終え、利用開始へ進む要求。access を Start に替え、作業先の権限は別に確かめる'},
  executePlaces:{args:['RepositoryManagement.Command'],returns:'RepositoryManagement.Outcome',note:'リポジトリの登録・解除・照合と、作業領域の作成・改名・削除、結果の照会の要求。成立したら placesModel・repositories・workspaces を一緒に替える。使用中のものがなくなったら、access を Start に替える'},
  inspectPlace:{args:['text'],returns:'RepositoryManagement.Inspection',note:'サーバー上の場所を読み取る要求。何も変えない'},
  inquireSource:{args:['SourceControl.Inquiry'],returns:'text?',note:'除外の問い合わせ。追加できない理由か、判定の文を返す'},
  settleMessage:{args:['text','Ending'],note:'見せ終えた知らせの番号と、終わり方。利用者が閉じたか、見せておく時間が過ぎたか。渡す側は、次から外す'},
  openApart:{args:['Place','text','Target?'],note:'参照先を、いまの外観・使用先のまま、別に開くよう頼む。元の表示は変えない。開いた側で権限をもう一度確かめ、startPlace で始める'},
  detach:{args:['Page','Detail[]','text','Target?'],note:'いまの画面を、画面固有の条件・今の外観・使用先で、同じ表示を別に開くよう頼む。開いた側で権限をもう一度確かめる。入力・確認中の操作・終わっていない要求は渡さない。開いた後は独立する'}
 },
 methods:{
  navigate:{args:['text'],note:'帯の入口を選んだ。プロフィールは、現在地を変えずに重ねて開く',run:({current,request,openProfile}:Methods,id:string)=>{
   if(id==='profile')openProfile()
   else if(id!==current)request({to:'page',id})
  }},
  enter:{args:['text'],note:'内容を示せない行き先の「戻る」と、利用開始の管理の入口。移ると、その操作は消える',run:({request}:Methods,id:string)=>request({to:'page',id},true)},
  choose:{args:['text','text?'],note:'利用開始か管理で、使用先を選んだ。作業領域を省くと、組み込む側が決める',run:({request}:Methods,repository:string,workspace?:string)=>request({to:'target',target:{repository,...(workspace?{workspace}:{})}},true)},
  changeRepository:{args:['text'],run:({access,request}:Methods,id:string)=>{if(access.stage==='Work'&&id!==access.repository.id)request({to:'target',target:{repository:id}})}},
  changeWorkspace:{args:['text'],run:({access,request}:Methods,id:string)=>{if(access.stage==='Work'&&id!==access.workspace.id)request({to:'target',target:{repository:access.repository.id,workspace:id}})}},
  travel:{public:true,args:['text','Place?','Target?'],note:'履歴の戻る・進むで選ばれた項目へ移る。項目に残した画面・対象と、替わる使用先を添える。組み込む側は、使用先が替わる項目なら使えるかを確かめ、画面の位置を元へ戻してから呼び、resume で移る。本人の確認の前には使わない',run:({request}:Methods,id:string,place?:Place,target?:Readonly<{repository:string;workspace?:string|undefined}>)=>request({to:'history',id,...(place?{place}:{}),...(target?{target}:{})})},
  request:{args:['Move','boolean?'],note:'すべての移動の入口。使用先が替わる移動は、先に行き先を使えるかを確かめ、未保存の入力があれば画面に確認させ、続ける場合だけ移る。取り消したときと、続けても移れなかったときは、元の対象・入力・選択を保つ',run:({access,pending,setEntering,setSettledIn,setRefused,checkTarget,refuse,ask}:Methods,move:Move,inside=false)=>{
   setEntering(inside);setSettledIn(true);setRefused(undefined)
   const other=move.to==='run'&&access.stage==='Work'&&move.target.workspace!==access.workspace.id?{repository:access.repository.id,workspace:move.target.workspace}:undefined,
    target=move.to==='target'?move.target:other,reason=target&&checkTarget(target)
   if(reason){refuse(reason);return}
   // 確認が開いたまま別の移動が始まったときは、同じ画面から確かめ直し、確認を重ねない。
   ask(move,[],pending?.place)
  }},
  ask:{args:['Move','text[]','text?'],note:'未保存の入力を持つ画面へ、置いた順に一つずつ確かめる。同意を得た画面（agreed）には、同じ移動では二度確かめない。確かめる画面が残っていなければ移る。対象は、LeaveGuard に対応する配置のうち、いま表示しているもの。確認を提供しない画面は、未保存の入力を持たない',run:({supporters,setPending,afterUpdate,proceed}:Methods,move:Move,agreed:readonly string[],first?:string)=>{
   const left=supporters.LeaveGuard.filter(x=>!agreed.includes(x.place)&&x.methods.unsaved()),next=left.find(x=>x.place===first)??left[0]
   if(!next){setPending(undefined);proceed(move);return}
   const turn='leave-'+(++told),place=next.place
   setPending({move,turn,place,agreed})
   // 画面がすぐ答えても、待っている移動と照らせるよう、待つ移動を覚えた後に確認を求める。
   afterUpdate(()=>{
    const shown=supporters.LeaveGuard.find(x=>x.place===place)
    // 確かめる画面が先に消えたら、答えは来ない。待たずに、移動をやめる。
    if(shown)shown.methods.confirmLeave(turn,move.to==='signOut'?'SignOut':'Move')
    else setPending(old=>old?.turn===turn?undefined:old)
   })
  }},
  decideLeave:{args:['text','boolean'],note:'画面の答え。待っている確認の番号と違う答え（置き換わった確認・別の画面からの遅れた答え）と、二度目の答えは使わない。同意なら残りの画面を確かめ、取消なら移動の全体をやめる',run:({pending,setPending,ask}:Methods,turn:string,go:boolean)=>{
   if(!pending||turn!==pending.turn||answered.has(pending))return
   answered.add(pending)
   if(go)ask(pending.move,[...pending.agreed,pending.place])
   else setPending(undefined)
  }},
  follow:{args:['Link'],note:'画面の中の参照をたどる。移ると、押した行は消える',run:({request}:Methods,{to,...at}:Link)=>request({to:'place',place:{page:pages[to],...at}},true)},
  switchTo:{args:['Page'],note:'トピックの一覧と宿題を切り替える。元の画面へ戻る先は変えない',run:({request}:Methods,page:Page)=>request({to:'place',place:{page},stay:true},true)},
  openChild:{args:['ChildScreen','text?'],note:'いまの画面に重ねて、別の画面を開く。重ねる間も、下の画面の入力・選択・位置を保つ',run:({access,setChild,setChildItem,setChildScope}:Methods,screen:ChildScreen,item?:string)=>{setChild(screen);setChildItem(item);setChildScope(access.scope)}},
  askCloseChild:{note:'重ねた画面を閉じる要求。入力があれば、その画面が確かめてから closeChild を返す。まだ画面を示せないときは、すぐに閉じる',run:({supporters,setChild}:Methods)=>{const [x]=supporters.ChildGuard;if(x)x.methods.requestClose();else setChild(undefined)}},
  closeChild:{run:({setChild}:Methods)=>setChild(undefined)},
  finishChild:{args:['text'],note:'重ねた画面で作った対象を、下の画面で選ぶ。元の画面へ戻る先は変えない',run:({access,current,setChild,setArrivals,afterUpdate,focusShown}:Methods,item:string)=>{
   setChild(undefined)
   setArrivals(old=>arriving(heldIn(old,access),{page:current,item,home:homeOf(access),scope:access.scope}))
   afterUpdate(()=>focusShown())
  }},
  finishSource:{args:['text','text'],note:'加えたか、版を替えた子を、ソース管理で選び、結果を示す',run:({setChild,afterUpdate,children}:Methods,name:string,text:string)=>{setChild(undefined);afterUpdate(()=>children.SourceControl?.showChild(name,text))}},
  openMerged:{args:['text'],note:'取り込み先の変更を開く。使用中の作業領域ならその作業ツリーを示し、違えば使用先を替えて、その作業ツリーから始める',run:({access,setChild,afterUpdate,children,focusShown,request}:Methods,workspace:string)=>{
   setChild(undefined)
   if(access.stage!=='Work')return
   if(workspace===access.workspace.id)afterUpdate(()=>{children.SourceControl?.showTree();afterUpdate(()=>focusShown())})
   else request({to:'target',target:{repository:access.repository.id,workspace},place:{page:'git',item:'',part:'tree'}},true)
  }},
  focusShown:{note:'いま置いている画面の内容へ、焦点を移す',run:({children}:Methods)=>(children.SourceControl??children.Summary??children.Work??children.Files??children.Topics??children.Homework??children.Meetings??children.Repositories??children.Workspaces??children.Users??children.Settings??children.Comparison??children.Handover??children.Revocation??children.Offboarding??children.Personal??children.Transfer??children.Service??children.Migration??children.Closure??children.VacancyBody)?.focus()},
  goBack:{note:'参照をたどる前の画面へ戻る。対象は渡さず、画面が覚えている選択と位置を使う',run:({origins,request}:Methods)=>{const page=origins.at(-1);if(page)request({to:'place',place:{page},back:true},true)}},
  openPersonal:{returns:'text?',note:'プロフィールを閉じて、本人のデータとAIの利用の画面へ移る。移れない理由は、共通の位置で知らせる',run:({current,setProfileOpen,request}:Methods):undefined=>{setProfileOpen(false);if(current!=='personal')request({to:'place',place:{page:'personal'}},true)}},
  proceed:{args:['Move'],note:'成立させるのは組み込む側。移れなかった理由は、共通の位置で知らせる。ログアウトだけは、頼んだプロフィールの中に示す',run:({access,source,origins,filesModel,readFile,readProcedure,setTrail,setArrivals,current,vacancy,previous,setPrevious,visit,child,setChild,setSignOutFailure,moveTo,changeTarget,openTarget,resume,signOut,refuse,setVisit}:Methods,move:Move)=>{
   if(move.to==='signOut'){setSignOutFailure(signOut());return}
   const reason=move.to==='page'?moveTo(move.id):move.to==='place'?moveTo(move.place.page):move.to==='target'?changeTarget(move.target):move.to==='run'?openTarget(move.target):resume(move.id)
   if(reason){refuse(reason);return}
   const {trail,closes,...next}=afterMove(move,{access,source,origins,current,previous,visit,child,vacant:!!vacancy})
   if(closes)setChild(undefined)
   setPrevious(next.previous)
   setTrail(trail)
   setArrivals(old=>arrivedAt(old,move,access,source))
   setVisit(next.visit)
   if(move.to!=='place')return
   // 参照先のファイルは、まだ取得していなければ、着く前に頼む。手続きは、対象ごとに内容が違うため、着く前に頼む。履歴の移動では、resume を受けた側が取り直す。
   const {page,item}=move.place
   if(page==='files'){if(item&&!filesModel?.documents.some(x=>x.path===item))readFile(item)}
   else{const due=awaitedOf(page,item);if(due)readProcedure(page,due.item)}
  }},
  refuse:{args:['text'],note:'移れなかった理由を、共通の位置で知らせる',run:({access,setRefused}:Methods,text:string)=>setRefused({id:'move-'+(++told),kind:'Workbench.MoveRefused',args:{scope:access.scope,text}})},
  closeMessage:{args:['MessageAnswer'],run:({settle}:Methods,to:MessageAnswer)=>settle(to.id,'closed')},
  settle:{args:['text','Ending'],note:'一件に一度だけ答える。遅れた答えと、二度目の答えは使わない',run:({requests,refused,setRefused,ended,setEnded,settleMessage}:Methods,id:string,how:Ending)=>{
   if(refused?.id===id){setRefused(undefined);return}
   const request=requests.find(x=>x.id===id)
   if(!request||settled.has(request)||ended.includes(id))return
   settled.add(request)
   // 渡す側が外し終えた番号は、もう覚えておかない。
   setEnded([...ended.filter(x=>requests.some(r=>r.id===x)),id]);settleMessage(id,how)
  }},
  changeTheme:{args:['text'],run:({setChosenTheme}:Methods,id:string)=>setChosenTheme(id)},
  openRun:{args:['ExecutionMonitor.ExecutionTarget'],note:'選んだ実行の画面へ移り、選んだ試行へ焦点を移す。いまの画面を離れるため、ほかの移動と同じ確認を通す',run:({request}:Methods,target:ExecutionTarget)=>request({to:'run',target},true)},
  openFromSource:{args:['SourceControl.Destination'],returns:'text?',note:'取り込みと子の操作は、変更を見たまま重ねて開く。参照先へは同じ画面で移り、戻る操作で元の版へ戻る',run:({openChild,request}:Methods,target:Destination):undefined=>{
   if(target.to==='reference')request({to:'place',place:referenceOf(target.reference)},true)
   else if(target.to==='file')request({to:'place',place:{page:'files',item:target.path,...(target.version?{part:'at:'+target.version}:{})}},true)
   else if(target.to==='merge')openChild('MergeWorkspaces')
   else if(target.to==='addChild')openChild('AddSubmodule')
   else if(target.to==='switchChild')openChild('SwitchSubmoduleRevision',target.name)
  }},
  openReferenceApart:{args:['text'],run:({access,openApart,theme}:Methods,reference:string)=>openApart(referenceOf(reference),theme,access.stage==='Work'?{repository:access.repository.id,workspace:access.workspace.id}:undefined)},
  detachScreen:{args:['Detail[]'],run:({access,current,detach,theme}:Methods,details:readonly Detail[])=>detach(current,details,theme,access.stage==='Work'?{repository:access.repository.id,workspace:access.workspace.id}:undefined)},
  openProfile:{args:['boolean?'],run:({setProfileOpen,setProfileInside,setSignOutFailure,setRisk,unsaved}:Methods,inside=false)=>{setSignOutFailure(undefined);setRisk(unsaved());setProfileInside(inside);setProfileOpen(true)}},
  closeProfile:{note:'閉じる操作と、履歴の戻る。使用先・現在地・入力は変えない。焦点は開いた操作へ戻る。内容の中の操作から開いて、その操作が消えていれば、現れた内容へ移す',run:({profileInside,setProfileOpen,afterUpdate,children,focusShown}:Methods)=>{
   setProfileOpen(false)
   if(profileInside)afterUpdate(()=>{
    if(children.GettingStarted)children.GettingStarted.resume()
    else focusShown()
   })
  }},
  startSignIn:{run:({setEntering,setChild,signIn}:Methods)=>{setEntering(true);setChild(undefined);signIn()}},
  requestSignOut:{run:({signingOut,setSignOutFailure,request}:Methods)=>{if(signingOut)return;setSignOutFailure(undefined);request({to:'signOut'},true)}},
  unsaved:{public:true,returns:'boolean',note:'画面に未保存の入力があるか。起動する側が、ページを離れる前の確認に使う',run:({supporters}:Methods)=>supporters.LeaveGuard.some(x=>x.methods.unsaved())}
 },
 messages:{
  MoveRefused:{key:'K023',note:'共通枠の移動を断られたとき。元の表示と入力は残っている',args:{scope:'text',text:'text'},events:{close:{note:'閉じる'}},priority:'High',
   composition:{part:'Toast',of:'Toast.Primary',props:{tone:'Warning',icon:'warning',onClose:event('close')},children:[words(bind('args.text'))]}}
 },
 composition:{group:[
  {part:'Entrance',of:'Application.Base',when:equals('access.stage','SignIn'),props:{narrow:bind('narrow'),label:str('Workbench.SignIn.Title')},slots:{
   titleBar:[{part:'EntranceBar',of:'TitleBar.Primary',props:{narrow:bind('narrow')},slots:{leading:[{part:'Logo',of:'Icon.Large',props:{src:bind('mark.logo'),label:bind('mark.name')}},{part:'Product',of:'Text.BodyLarge',props:{role:'Strong'},children:[words(str('Workbench.Shell.Product'))]}]}}],
   children:[{part:'SignIn',of:'SCR-000022',initialFocus:bind('landing'),props:{model:bind('access.signIn'),signIn:event('startSignIn')}}]
  }},
  {part:'Recovery',of:'Application.Base',when:equals('access.stage','Recovery'),note:'管理権限の再確立だけに使う、限定した入口。機能・使用先・実行モニターは出さない',props:{narrow:bind('narrow'),label:str('Workbench.Shell.Recovery')},slots:{
   titleBar:[{part:'RecoveryBar',of:'TitleBar.Primary',props:{narrow:bind('narrow')},slots:{
    leading:[{part:'RecoveryLogo',of:'Icon.Large',props:{src:bind('mark.logo'),label:bind('mark.name')}},{part:'RecoveryProduct',of:'Text.BodyLarge',props:{role:'Strong'},children:[words(str('Workbench.Shell.Product'))]}],
    trailing:[{part:'RecoverySignOut',of:'Button.Secondary',props:{onClick:event('requestSignOut'),disabled:bind('signingOut')},children:[words(str('Workbench.Profile.SignOut'))]}]
   }}],
   children:[
    {part:'RecoveryProblem',of:'Frame.Primary',when:present('signOutReason'),note:'ログアウトできなかった理由。この入口には、共通の知らせの置き場がない',props:{role:'Alert'},appearance:{Container:{PaddingBlockStart:'L6'}},children:[{part:'RecoveryProblemText',of:'Text.BodyMedium',props:{role:'Strong'},children:[words(bind('signOutReason'))]}]},
    {part:'RecoveryRequest',of:'SCR-000046',when:recovery('Request','recoveryRequestModel'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
     decideLeave:event('decideLeave'),model:bind('recoveryRequestModel'),narrow:bind('narrow'),memoryId:concat(bind('access.scope'),' Request'),execute:event('executeRecoveryRequest'),refresh:event('refreshRecovery','Request'),accept:event('enterRecovery','Acceptance')
    }},
    {part:'RecoveryApproval',of:'SCR-000047',when:recovery('Approval','recoveryApprovalModel'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
     decideLeave:event('decideLeave'),model:bind('recoveryApprovalModel'),narrow:bind('narrow'),memoryId:concat(bind('access.scope'),' Approval'),execute:event('executeRecoveryApproval'),refresh:event('refreshRecovery','Approval')
    }},
    {part:'RecoveryAcceptance',of:'SCR-000048',when:recovery('Acceptance','recoveryAcceptanceModel'),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
     model:bind('recoveryAcceptanceModel'),narrow:bind('narrow'),memoryId:concat(bind('access.scope'),' Acceptance'),execute:event('executeRecoveryAcceptance'),refresh:event('refreshRecovery','Acceptance'),finish:event('leaveRecovery')
    }},
    {part:'RecoveryWaiting',of:'StateView.Primary',when:not(any(recovery('Request','recoveryRequestModel'),recovery('Approval','recoveryApprovalModel'),recovery('Acceptance','recoveryAcceptanceModel'))),props:{kind:'Loading',message:str('Workbench.Shell.NotReady',{name:str('Workbench.Shell.Recovery')})}}
   ]
  }},
  {part:'Application',of:'Application.Workbench',when:entered,props:{
   narrow:bind('narrow'),label:bind('name'),
   titleBarContent:{
    leading:nodes({group:[
     field('Repository','repo',str('Workbench.Entity.Repository'),{
      value:bind('access.repository.id'),options:repeat({of:bind('repositories'),as:'x',key:bind('x.id')},{id:bind('x.id'),label:bind('x.name')}),
      onChange:event('changeRepository'),manage:choose('permitted.repositories',event('navigate','repositories'))
     }),
     {part:'Divider',of:'Divider.Vertical',appearance:{Container:{HeightMode:'Fixed'}}},
     field('Workspace','workspace',str('Workbench.Entity.Workspace'),{
      value:bind('access.workspace.id'),
      options:repeat({of:bind('workspaces'),as:'x',key:bind('x.id')},{id:bind('x.id'),label:bind('x.name'),supplement:bind('x.kind')}),
      onChange:event('changeWorkspace'),manage:choose('permitted.workspaces',event('navigate','workspaces'))
     },{part:'WorkspaceKind',of:'Badge.Outlined',appearance:{Container:{WidthMode:'Hug'}},children:[{value:bind('access.workspace.kind')}]})
    ],when:working}),
    trailing:nodes(
    {part:'ThemeMenu',of:'Popover.Primary',when:bind('narrow'),note:'図柄だけの入口にし、リポジトリ・作業領域の名前の幅を残す。選択中の外観はメニューの現在地で示す',props:{label:str('Workbench.Appearance.Label')},slots:{
     trigger:[{part:'ThemeButton',of:'IconButton.Primary',props:{label:str('Standard.Format.Labeled',{label:str('Workbench.Appearance.Label'),value:bind('themeName')}),onClick:event('toggle')},children:[{part:'ThemeButtonIcon',of:'Icon.Small',props:{icon:'palette'}}]}],
     children:[{part:'ThemeList',of:'Menu.Primary',children:[{
      part:'ThemeItem',of:'MenuItem.Primary',each:{of:bind('themes'),as:'x',key:bind('x.id')},
      props:{current:equals('x.id',bind('theme')),onClick:sequence(event('close'),event('changeTheme',bind('x.id')))},
      children:[{value:bind('x.name')}]
     }]}]
    }},
    {...field('Theme','palette',str('Workbench.Appearance.Label'),{
     value:bind('theme'),options:repeat({of:bind('themes'),as:'x',key:bind('x.id')},{id:bind('x.id'),label:bind('x.name')}),onChange:event('changeTheme')
    }),when:not('narrow')},
    {part:'Monitor',of:'ExecutionMonitor.Primary',when:all(working,present('source')),props:{
     narrow:bind('narrow'),repository:bind('access.repository.name'),workspaces:bind('monitored'),current:bind('access.workspace.id'),
     source:bind('source'),note:bind('monitorNote'),onOpen:event('openRun')
    }}
   )
  },
  functionBarContent:{
   items:choose(working,functions.map(f=>({id:f.id,icon:f.id,label:f.label,current:equals('functionId',f.id)})),[]),
   secondary:repeat({of:bind('managing'),as:'x',key:bind('x.id')},{id:bind('x.id'),icon:bind('x.icon'),label:bind('x.label'),current:equals('current',bind('x.id'))}),
   profile:choose(present('profile'),{id:'profile',label:places.profile,content:nodes({part:'Profile',of:'Avatar.Medium',props:{initials:bind('profile.initials')}})}),
   onSelect:event('navigate')
  },
  common:nodes({part:'Messages',of:'MessageArea.Primary',props:{requests:bind('told'),kinds:messageKinds(),onElapsed:event('settle',raised(0),'elapsed')},children:[
   {group:[messages('shownMessage',event('closeMessage',raised(0)))],each:{of:bind('told'),as:'shownMessage',key:bind('shownMessage.id'),only:bind('shown')}}
  ]})
 },children:[
  {part:'Place',of:'Frame.Primary',identity:bind('visit'),appearance:{Container:{WidthMode:'Fill',HeightMode:'Fill'}},note:'現在地の画面。同じ画面の別の対象へ移ったときに、作り直す',children:[
   {part:'GettingStarted',of:'SCR-000023',initialFocus:bind('landing'),when:all(equals('access.stage','Start'),not(any(...anywhere.map(x=>equals('current',x))))),props:{
    model:bind('access.start'),narrow:bind('narrow'),permitted:{repositories:bind('permitted.repositories'),workspaces:bind('permitted.workspaces'),users:bind('permitted.users')},
    inquire:event('inquireTargets'),choose:event('choose'),manage:event('enter'),openProfile:event('openProfile',true)
   }},
   {part:'SourceControl',of:'SCR-000021',when:all(working,equals('current','git'),present('sourceModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    workspace:bind('access.workspace'),narrow:bind('narrow'),
    model:bind('sourceModel'),memoryId:bind('sourceMemoryId'),initialView:bind('startView'),initialPosition:bind('startPosition'),
    origin:bind('origin'),goBack:event('goBack'),
    execute:event('executeSource'),operate:event('operateSource'),open:event('openFromSource'),openApart:event('openReferenceApart'),inquire:event('inquireSource'),
    detach:event('detachScreen'),decideLeave:event('decideLeave')
   }},
   {part:'Summary',of:'SCR-000024',when:all(working,equals('current','summary'),present('summaryModel')),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('summaryModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),
    refresh:event('refresh','summary'),open:event('follow'),detach:event('detachScreen',[])
   }},
   {part:'Work',of:'SCR-000025',when:all(working,equals('current','road'),present('workModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('workModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executeWork'),refresh:event('refresh','road'),open:event('follow'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Files',of:'SCR-000029',when:all(working,equals('current','files'),present('filesModel')),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('filesModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    read:event('readFile'),readRest:event('readFolder'),refresh:event('refresh','files'),open:event('follow'),openExternal:event('openExternal'),goBack:event('goBack'),detach:event('detachScreen')
   }},
   {part:'Topics',of:'SCR-000026',when:all(working,equals('current','topics'),present('recordsModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('recordsModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executeRecords'),refresh:event('refresh','topics'),open:event('follow'),switchTo:event('switchTo','homework'),create:event('openChild','CreateTopic'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Homework',of:'SCR-000027',when:all(working,equals('current','homework'),present('recordsModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('recordsModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executeRecords'),refresh:event('refresh','homework'),open:event('follow'),switchTo:event('switchTo','topics'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Meetings',of:'SCR-000028',when:all(working,equals('current','meet'),present('recordsModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('recordsModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executeRecords'),refresh:event('refresh','meet'),open:event('follow'),create:event('openChild','CreateMeeting'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Repositories',of:'SCR-000030',when:managed('repositories'),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('placesModel'),current:bind('using'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executePlaces'),use:event('choose'),create:event('openChild','RegisterRepository'),refresh:event('refresh','repositories'),open:event('follow'),goBack:event('goBack')
   }},
   {part:'Workspaces',of:'SCR-000031',when:managed('workspaces'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('placesModel'),current:bind('using'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executePlaces'),use:event('choose'),create:event('openChild','CreateIsolation',raised(0)),refresh:event('refresh','workspaces'),open:event('follow'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Users',of:'SCR-000032',when:managed('users','usersModel'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('usersModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),arrival:bind('arrived'),origin:bind('origin'),
    execute:event('executeUsers'),refresh:event('refresh','users'),open:event('follow'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Settings',of:'SCR-000033',when:all(working,managed('settings','settingsModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('settingsModel'),narrow:bind('narrow'),memoryId:bind('memoryId'),origin:bind('origin'),
    execute:event('executeSettings'),refresh:event('refresh','settings'),open:event('follow'),goBack:event('goBack'),decideLeave:event('decideLeave')
   }},
   {part:'Comparison',of:'SCR-000042',when:all(working,equals('current','comparison'),present('comparisonModel')),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('comparisonModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),refresh:event('refresh','comparison'),open:event('follow',{to:'work',item:raised()}),changeTarget:event('choose')
   }},
   {part:'Handover',of:'SCR-000043',when:procedure('handover'),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('handoverModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:concat(bind('memoryId'),' ',bind('arrived.item')),execute:event('executeHandover'),refresh:event('refresh','handover'),openUsers:event('follow',{to:'users'})
   }},
   {part:'Revocation',of:'SCR-000044',when:procedure('revocation'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('revocationModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:concat(bind('memoryId'),' ',bind('arrived.item')),execute:event('executeRevocation'),refresh:event('refresh','revocation'),arrival:bind('arrived.item'),decideLeave:event('decideLeave')
   }},
   {part:'Offboarding',of:'SCR-000045',when:procedure('offboarding'),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('offboardingModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:concat(bind('memoryId'),' ',bind('arrived.item')),execute:event('executeOffboarding'),refresh:event('refresh','offboarding'),openHandover:event('follow',{to:'handover',item:raised()}),decideLeave:event('decideLeave')
   }},
   {part:'Personal',of:'SCR-000049',when:all(equals('current','personal'),present('personalModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
    model:bind('personalModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),execute:event('executePersonal'),refresh:event('refresh','personal'),openTransfers:event('follow',{to:'transfer'}),decideLeave:event('decideLeave')
   }},
   {part:'Transfer',of:'SCR-000050',when:all(equals('current','transfer'),present('transferModel')),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('transferModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),execute:event('executeTransfer'),refresh:event('refresh','transfer'),arrival:bind('arrived'),current:choose(working,bind('access.repository.id')),open:event('follow',{to:'work',item:raised()})
   }},
   {part:'Service',of:'SCR-000051',when:all(equals('current','service'),present('serviceModel')),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('serviceModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),refresh:event('refresh','service')
   }},
   {part:'Migration',of:'SCR-000052',when:procedure('migration'),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('migrationModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),execute:event('executeMigration'),refresh:event('refresh','migration')
   }},
   {part:'Closure',of:'SCR-000053',when:procedure('closure'),identity:bind('access.scope'),initialFocus:bind('landing'),props:{
    model:bind('closureModel'),narrow:bind('narrow'),origin:bind('origin'),goBack:event('goBack'),memoryId:bind('memoryId'),execute:event('executeClosure'),refresh:event('refresh','closure')
   }},
   {part:'Vacancy',of:'MainContent.Base',when:present('vacancy'),note:'画面のない行き先。予定先・理由・戻る手段を示す',props:{heading:true,narrow:bind('narrow')},slots:{
    title:[{part:'VacancyTitle',of:'Text.HeadingLarge',props:{lines:'Keep'},children:[words(bind('name'))]}],
    children:[{part:'VacancyBody',of:'Frame.Primary',initialFocus:any('landing','closed'),appearance:{Container:{HeightMode:'Fill',Scroll:'Vertical',Align:'Center',Justify:'Center',Gap:'L6'}},children:[
     // 状態の表示は、置いた枠の高さを埋める。戻る操作を押し出したり押し縮めたりしないよう、表示だけの枠に入れる。
     {part:'VacancyGroup',of:'Frame.Primary',appearance:{Container:{Align:'Center',Gap:'L6'}},children:[
      {part:'VacancyNote',of:'Frame.Primary',children:[{part:'VacancyState',of:'StateView.Primary',props:{kind:bind('vacancy.kind'),message:bind('vacancy.message'),description:bind('vacancy.advice')}}]},
      {part:'ReturnRow',of:'Frame.Primary',when:present('back'),props:{keepClear:true},appearance:{Container:{WidthMode:'Hug'}},children:[{part:'Return',of:'Button.Secondary',props:{onClick:event('enter',bind('back.id'))},children:[words(bind('back.label'))]}]}
     ]}
    ]}]
   }}
  ]}
 ]},
 // いまの画面に重ねる画面。置く先の機能（childScreens の page）を開いている間だけ現れる。
 childDialog('CreateTopic','SCR-000035',all(working,present('recordsModel')),inputs,{model:bind('recordsModel'),execute:event('executeRecords'),created:event('finishChild')}),
 childDialog('CreateMeeting','SCR-000036',all(working,present('recordsModel')),inputs,{model:bind('recordsModel'),execute:event('executeRecords'),created:event('finishChild')}),
 childDialog('RegisterRepository','SCR-000037',managed('repositories'),inputs,{model:bind('placesModel'),inspect:event('inspectPlace'),execute:event('executePlaces'),created:event('finishChild')}),
 childDialog('CreateIsolation','SCR-000038',managed('workspaces'),inputs,{model:bind('placesModel'),repositoryId:bind('childRepository'),execute:event('executePlaces'),created:event('finishChild')}),
 {part:'MergeWaiting',of:'Dialog.Primary',when:all(working,equals('current','git'),equals('opened','MergeWorkspaces'),not(all(present('sourceModel'),present('placesModel')))),note:'作業領域の記録を取得するまでの表示',props:{title:childScreens.MergeWorkspaces.title,cancel:event('askCloseChild')},children:[{part:'MergeWaitingState',of:'StateView.Primary',props:{kind:'Loading',message:str('Workbench.Shell.NotReady',{name:str('Workbench.Function.Workspaces')})}}]},
 childDialog('MergeWorkspaces','SCR-000039',all(working,present('sourceModel'),present('placesModel')),choices,{model:bind('placesModel'),repositoryId:bind('access.repository.id'),workspaceId:bind('access.workspace.id'),requests:bind('sourceModel.requests'),narrow:bind('narrow'),compare:event('compareSource'),reread:event('refresh','workspaces'),operate:event('operateSource'),openDestination:event('openMerged')}),
 childDialog('AddSubmodule','SCR-000040',all(working,present('sourceModel')),inputs,{model:bind('sourceModel'),operate:event('operateSource'),created:event('finishSource')}),
 childDialog('SwitchSubmoduleRevision','SCR-000041',all(working,present('sourceModel')),choices,{model:bind('sourceModel'),childName:bind('childName'),narrow:bind('narrow'),operate:event('operateSource'),switched:event('finishSource')}),
 {part:'ProfileDialog',of:'Dialog.Primary',when:all(entered,present('profile')),props:{title:places.profile,open:bind('profileOpen'),closeOnBack:true,cancel:event('closeProfile'),reopen:event('openProfile',bind('profileInside'))},children:[
  {part:'ProfileScreen',of:'SCR-000034',props:{
   model:bind('profile'),risk:bind('risk'),signOutFailure:bind('signOutReason'),signingOut:bind('signingOut'),
   connect:event('connectHost'),disconnect:event('disconnectHost'),signOut:event('requestSignOut'),openPersonal:event('openPersonal')
  }},
  {part:'ProfileActions',of:'Frame.Primary',appearance:{Container:{Direction:'Horizontal',Justify:'End',PaddingBlockStart:'L6'}},children:[
   {part:'CloseProfile',of:'Button.Secondary',props:{onClick:call('ProfileDialog.close')},children:[words(str('Standard.Action.Close'))]}
  ]}
 ]}
 ]}
} satisfies UIDefinition
