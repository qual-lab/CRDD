import {all,bind,call,choose,equals,event,messageKinds,messages,nodes,not,present,raised,repeat,sequence,str,type Placed,type Str,type UIDefinition,type Value} from '@crdd/design'
import type {CrddWorkbenchMethods as Methods,CrddWorkbenchScope as Scope,Detail,Ending,Leaving,Message,MessageAnswer,Move,Vacancy} from '@ui/Workbench/ui'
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
 profile:str('Workbench.Function.Profile')
} as const
const names=new Map<string,Str>([...functions,...managements].map(x=>[x.id,x.label]))
const nameOf=(id:string):Str=>names.get(id)??places.start
const managementOf=(id:string)=>managements.find(x=>x.id===id)?.id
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
/** 最初の状態を決める公開入力。 */
type Start=Pick<Scope,'initialProfile'|'access'>
const working=equals('access.stage','Work')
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
  }
 },
 types:{
  WorkbenchFunction:functions.map(f=>f.id),
  Page:['start',...functions.map(f=>f.id),...managements.map(m=>m.id)],
  WorkspaceKind:['Direct','Isolation'],
  Workspace:{id:'text',name:'text',kind:'WorkspaceKind'},
  Choice:{id:'text',name:'text'},
  Access:[
   {stage:['SignIn'],session:'text',scope:'text',signIn:'SignIn.Model'},
   {stage:['Start'],session:'text',scope:'text',start:'GettingStarted.Model'},
   {stage:['Work'],session:'text',scope:'text',repository:'Choice',workspace:'Workspace'}
  ],
  Permitted:{repositories:'boolean',workspaces:'boolean',users:'boolean',settings:'boolean'},
  // workspace を省くと、組み込む側が確かめて決める。
  Target:{repository:'text',workspace:'text?'},
  Move:[
   {to:['page'],id:'text'},{to:['target'],target:'Target'},{to:['run'],target:'ExecutionMonitor.ExecutionTarget'},
   {to:['source'],target:'SourceControl.Destination'},{to:['history'],id:'text'},{to:['signOut']}
  ],
  // 画面の確認を待っている移動。turn は確認ごとの番号、place はいま確かめている画面、agreed は破棄に同意を得た画面。
  LeavePurpose:['Move','SignOut'],
  Leaving:{move:'Move',turn:'text',place:'text',agreed:'text[]'},
  SourceOpening:['Within','Same','Separate'],
  SourceOpenings:{fetch:'SourceOpening',pull:'SourceOpening',push:'SourceOpening',merge:'SourceOpening',reference:'SourceOpening'},
  SourcePosition:{repository:'text',position:'SourceControl.Position'},
  Vacancy:{kind:'StateView.StateKind',message:'str',advice:'str?'},
  Return:{id:'text',label:'str'},
  Managing:{id:'text',icon:'IconKey',label:'str'},
  ChosenRun:{task:'text',attempt:'text'},
  Brand:{id:'text',themes:'Choice[]'},
  Detail:{key:'text',value:'text'},
  Ending:['closed','elapsed']
 },
 properties:{
  access:{type:'Access',note:'いまの段階。SignIn は共有環境の本人確認の前、Start は本人は確かめたが作業先が決まっていない間、Work は使用先を確かめた後。session は、本人を確かめるたびに新しくする番号。scope は、本人か使用先が替わるたびに新しくする番号で、同じ使用先へ戻っても使い回さない'},
  profile:{type:'Profile.Model?',note:'確かめた本人。SignIn では使わない'},
  permitted:{type:'Permitted',note:'許可された管理の入口。許可のないものは、入口を出さず、開いていた内容を閉じる'},
  current:{type:'Page',default:'summary',note:'現在地。Work では機能か管理、Start では start か管理。機能ごとに、置く画面を composition の when で決める'},
  reached:{type:'ExecutionMonitor.ExecutionTarget?',note:'実行モニターから移ってきたときの、選んだ実行'},
  repositories:{type:'Choice[]',default:[],note:'この本人が使えるリポジトリ。使用中のものを含む'},
  workspaces:{type:'Workspace[]',default:[],note:'使用中のリポジトリの作業領域'},
  source:{type:'ExecutionMonitor.ExecutionSource?',note:'実行の一覧。Work のときだけ渡す'},
  monitorNote:'text?',
  sourceModel:{type:'SourceControl.Model?',note:'ソース管理の対象。ソース管理を開くときだけ渡す。まだ取得していない間も、その状態（status）で渡す'},
  sourceView:{type:'SourceControl.View?',note:'ソース管理の最初の表示。省くと、画面の標準の表示から始める'},
  sourcePosition:{type:'SourcePosition?',note:'ソース管理で最初に選ぶ対象と、それがあるリポジトリ。別に開いた表示が、元の位置から始めるために使う'},
  startPosition:{type:'SourceControl.Position?',note:'いまの使用先で使える、最初に選ぶ対象。作業領域の番号はリポジトリをまたいで重なるため、リポジトリも照らす',get:({access,sourcePosition:at}:Scope)=>access.stage==='Work'&&at?.repository===access.repository.id?at.position:undefined},
  sourceOpenings:{type:'SourceOpenings',note:'ソース管理から操作・参照を開くときの、操作ごとの開き方。画面の中で確かめる（Within）、同じ画面で移る（Same）、別に開いて見比べる（Separate）。元の画面を外すのは Same だけ'},
  requests:{type:'Message[]',default:[],note:'共通の位置で見せる知らせ。番号は一件ごとに決め、別の知らせに使い回さない。着いた順に、見せるために要る値だけを持つ。scope には、起きたときの access.scope を入れる。どの結果でどの知らせを選ぶかは、渡す側が決める'},
  narrow:{type:'boolean',condition:'Narrow'},
  mark:{type:'BrandAsset',condition:'Brand',note:'入口の帯に置くロゴ'},
  brand:{type:'Brand',note:'ブランドと、選べる外観'},initialTheme:'text',
  locale:{type:'text?',note:'文言のロケール。省くと、置いた場所のロケールを使う'},
  chosenTheme:{type:'text?',state:true,note:'利用者が選んだ外観。選ぶ前は、起動時の外観（initialTheme）を使う'},
  pending:{type:'Leaving?',state:true,resets:['current','access.scope','access.stage'],note:'画面の確認を待っている移動'},
  refused:{type:'Message?',state:true,resets:['current','access.scope','access.stage'],note:'共通枠の移動を断られた理由の知らせ'},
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
  theme:{type:'text',get:({chosenTheme,initialTheme}:Scope)=>chosenTheme??initialTheme},
  themeName:{type:'text',get:({themes,theme}:Scope)=>themes.find(x=>x.id===theme)?.name??theme},
  monitored:{note:'実行モニターに並べる作業領域',get:({workspaces}:Scope)=>workspaces.map(x=>({key:x.id,name:x.name}))},
  vacancy:{type:'Vacancy?',note:'現在地に置く画面がないときに、代わりに示すこと',get:({access,current,permitted,sourceModel,name}:Scope):Vacancy|undefined=>{
   if(access.stage==='SignIn')return
   const management=managementOf(current)
   if(management&&!permitted[management])return {kind:'Denied',message:str('Workbench.Shell.Closed',{name}),advice:access.stage==='Start'?str('Workbench.Shell.ClosedStart'):str('Workbench.Shell.ClosedAdvice')}
   if(access.stage==='Start')return management&&{kind:'Unselected',message:str('Workbench.Shell.Unconnected',{name}),advice:str('Workbench.Shell.UnconnectedStart',{name})}
   if(current==='git')return sourceModel?undefined:{kind:'Loading',message:str('Workbench.Shell.NotReady',{name})}
   return {kind:'Unselected',message:str('Workbench.Shell.Unconnected',{name}),advice:str('Workbench.Shell.UnconnectedAdvice',{name})}
  }},
  chosenRun:{type:'ChosenRun?',note:'実行モニターで選んだ実行の番号。一覧から読めなければ示さない',get:({reached,source,current}:Scope)=>{
   if(!reached||current!=='road'||source?.status!=='Ready')return
   const run=source.runs.find(x=>x.workspace===reached.workspace&&x.task.key===reached.task&&x.attempt.key===reached.attempt)
   return run&&{task:run.task.display,attempt:run.attempt.display}
  }},
  managing:{type:'Managing[]',note:'帯の下に置く、許可された管理の入口。リポジトリと作業領域の管理は、使用先の欄と利用開始から開く',get:({permitted}:Scope)=>[
   ...permitted.users?[{id:'users',icon:'users' as const,label:nameOf('users')}]:[],
   ...permitted.settings?[{id:'settings',icon:'settings' as const,label:nameOf('settings')}]:[]
  ]},
  back:{type:'Return?',note:'画面のない行き先から戻る所',get:({access,current,previous,permitted}:Scope)=>{
   const id=access.stage==='Start'?'start':previous,management=id&&managementOf(id)
   return id&&id!==current&&(!management||permitted[management])?{id,label:str('Workbench.Shell.Return',{name:nameOf(id)})}:undefined
  }}
 },
 events:{
  signIn:{note:'外部のログインを始める要求。始め直したときは、前の答えを使わない'},
  inquireTargets:{note:'使える作業先を、もう一度調べる要求'},
  checkTarget:{args:['Target'],returns:'text?',note:'使用先を替えられるかの事前の確認。手元で分かる範囲ですぐに答え、替えずに、替えられない理由だけを返す。正式な確認は changeTarget・openTarget で行う'},
  changeTarget:{args:['Target'],returns:'text?',note:'使用先の変更。権限・対象・選択をもう一度確かめ、成立したときだけ access・current・置く画面の対象・履歴を一緒に替える。替えなければ理由を返す。受け付けた後に断るときは、requests の知らせで伝える'},
  moveTo:{args:['text'],returns:'text?',note:'機能・管理の画面への遷移を、行き先の id で頼む。移れば何も返さず、現在地（current）を替えるかこの UI を外す。すぐに断るなら理由を返し、受け付けた後に断るなら requests の知らせで伝える'},
  openTarget:{args:['ExecutionMonitor.ExecutionTarget'],returns:'text?',note:'選んだ実行の画面への遷移を頼む。別の作業領域の実行なら、使用先も一緒に替える。答え方は moveTo と同じ'},
  resume:{args:['text'],returns:'text?',note:'travel で頼まれた履歴の項目へ移る要求。確認の後に一度だけ届く。答え方は moveTo と同じ'},
  signOut:{returns:'text?',note:'ログアウトの要求。成立したら access を SignIn に替え、前の本人の履歴を使わない。すぐに断るなら理由を返す。待つ間は signingOut、受け付けた後の失敗は signOutProblem で渡す'},
  connectHost:{returns:'text?',note:'Gitホストの連携を始める要求。始められない理由だけを返す。始めた後の結果は profile.link で渡す'},
  disconnectHost:{returns:'text?',note:'Gitホストの連携を外す要求。始められない理由だけを返す。始めた後の結果は profile.link で渡す。使用中の対象を使えなくなったら、access を Start に替える'},
  openPersonal:{returns:'text?',note:'本人の手続きの画面を開く要求。開けない理由を返す'},
  executeSource:{args:['SourceControl.Command'],returns:'boolean',note:'ソース管理の操作の要求。反映まで確かめられたときだけ true を返す。受け付けただけ・断られた・結果が分からないときは false を返す'},
  openSource:{args:['SourceControl.Destination'],returns:'text?',note:'ソース管理から、操作・参照を開くよう頼む。sourceOpenings で渡した開き方で開き、開かなかったときに知らせる文を返す。Same の操作は、未保存の確認を済ませてから届く'},
  inquireSource:{args:['SourceControl.Inquiry'],returns:'text?',note:'除外の問い合わせ。追加できない理由か、判定の文を返す'},
  settleMessage:{args:['text','Ending'],note:'見せ終えた知らせの番号と、終わり方。利用者が閉じたか、見せておく時間が過ぎたか。渡す側は、次から外す'},
  detach:{args:['Detail[]','text','Target?'],note:'画面固有の条件・今の外観・使用先で、同じ表示を別に開くよう頼む。開いた側で権限をもう一度確かめる。入力・確認中の操作・終わっていない要求は渡さない。開いた後は独立する'}
 },
 methods:{
  navigate:{args:['text'],note:'帯の入口を選んだ。プロフィールは、現在地を変えずに重ねて開く',run:({current,request,openProfile}:Methods,id:string)=>{
   if(id==='profile')openProfile()
   else if(id!==current)request({to:'page',id})
  }},
  enter:{args:['text'],note:'画面のない行き先の「戻る」と、利用開始の管理の入口。移ると、その操作は消える',run:({request}:Methods,id:string)=>request({to:'page',id},true)},
  choose:{args:['text'],note:'利用開始で、使うリポジトリを選んだ',run:({request}:Methods,id:string)=>request({to:'target',target:{repository:id}},true)},
  changeRepository:{args:['text'],run:({access,request}:Methods,id:string)=>{if(access.stage==='Work'&&id!==access.repository.id)request({to:'target',target:{repository:id}})}},
  changeWorkspace:{args:['text'],run:({access,request}:Methods,id:string)=>{if(access.stage==='Work'&&id!==access.workspace.id)request({to:'target',target:{repository:access.repository.id,workspace:id}})}},
  travel:{public:true,args:['text'],note:'履歴の戻る・進むで選ばれた項目へ移る。組み込む側は、使用先が替わる項目なら使えるかを確かめ、画面の位置を元へ戻してから呼び、resume で移る。本人の確認の前には使わない',run:({request}:Methods,id:string)=>request({to:'history',id})},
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
  proceed:{args:['Move'],note:'成立させるのは組み込む側。移れなかった理由は、共通の位置で知らせる。ログアウトだけは、頼んだプロフィールの中に示す',run:({current,vacancy,setPrevious,setSignOutFailure,moveTo,changeTarget,openTarget,openSource,resume,signOut,refuse}:Methods,move:Move)=>{
   if(move.to==='signOut'){setSignOutFailure(signOut());return}
   const reason=move.to==='page'?moveTo(move.id):move.to==='target'?changeTarget(move.target):move.to==='run'?openTarget(move.target):move.to==='source'?openSource(move.target):resume(move.id)
   if(reason)refuse(reason)
   else if(!vacancy)setPrevious(current)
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
  openRun:{args:['ExecutionMonitor.ExecutionTarget'],note:'選んだ実行の画面へ移る。いまの画面を離れるため、ほかの移動と同じ確認を通す',run:({request}:Methods,target:ExecutionTarget)=>request({to:'run',target})},
  openFromSource:{args:['SourceControl.Destination'],returns:'text?',note:'元の画面を残すなら確認せずに開き、外すならほかの移動と同じ確認を通す',run:({sourceOpenings,openSource,request}:Methods,target:Destination)=>{
   if(sourceOpenings[target.to]!=='Same')return openSource(target)
   request({to:'source',target})
  }},
  detachScreen:{args:['Detail[]'],run:({access,detach,theme}:Methods,details:readonly Detail[])=>detach(details,theme,access.stage==='Work'?{repository:access.repository.id,workspace:access.workspace.id}:undefined)},
  openProfile:{args:['boolean?'],run:({setProfileOpen,setProfileInside,setSignOutFailure,setRisk,unsaved}:Methods,inside=false)=>{setSignOutFailure(undefined);setRisk(unsaved());setProfileInside(inside);setProfileOpen(true)}},
  closeProfile:{note:'閉じる操作と、履歴の戻る。使用先・現在地・入力は変えない。焦点は開いた操作へ戻る。内容の中の操作から開いて、その操作が消えていれば、現れた内容へ移す',run:({profileInside,setProfileOpen,afterUpdate,children}:Methods)=>{
   setProfileOpen(false)
   if(profileInside)afterUpdate(()=>{
    if(children.GettingStarted)children.GettingStarted.resume()
    else (children.SourceControl??children.VacancyBody)?.focus()
   })
  }},
  startSignIn:{run:({setEntering,signIn}:Methods)=>{setEntering(true);signIn()}},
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
  {part:'Application',of:'Application.Workbench',when:not(equals('access.stage','SignIn')),props:{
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
   items:choose(working,functions.map(f=>({id:f.id,icon:f.id,label:f.label,current:equals('current',f.id)})),[]),
   secondary:repeat({of:bind('managing'),as:'x',key:bind('x.id')},{id:bind('x.id'),icon:bind('x.icon'),label:bind('x.label'),current:equals('current',bind('x.id'))}),
   profile:choose(present('profile'),{id:'profile',label:places.profile,content:nodes({part:'Profile',of:'Avatar.Medium',props:{initials:bind('profile.initials')}})}),
   onSelect:event('navigate')
  },
  common:nodes({part:'Messages',of:'MessageArea.Primary',props:{requests:bind('told'),kinds:messageKinds(),onElapsed:event('settle',raised(0),'elapsed')},children:[
   {group:[messages('shownMessage',event('closeMessage',raised(0)))],each:{of:bind('told'),as:'shownMessage',key:bind('shownMessage.id'),only:bind('shown')}}
  ]})
 },children:[
  {part:'GettingStarted',of:'SCR-000023',initialFocus:bind('landing'),when:all(equals('access.stage','Start'),not(present('vacancy'))),props:{
   model:bind('access.start'),narrow:bind('narrow'),permitted:{repositories:bind('permitted.repositories'),workspaces:bind('permitted.workspaces'),users:bind('permitted.users')},
   inquire:event('inquireTargets'),choose:event('choose'),manage:event('enter'),openProfile:event('openProfile',true)
  }},
  {part:'SourceControl',of:'SCR-000021',when:all(working,equals('current','git'),present('sourceModel')),identity:bind('access.scope'),initialFocus:bind('landing'),supports:['LeaveGuard'],props:{
   workspace:bind('access.workspace'),narrow:bind('narrow'),
   model:bind('sourceModel'),initialView:bind('sourceView'),initialPosition:bind('startPosition'),
   execute:event('executeSource'),open:event('openFromSource'),inquire:event('inquireSource'),
   detach:event('detachScreen'),decideLeave:event('decideLeave')
  }},
  {part:'Vacancy',of:'MainContent.Base',when:present('vacancy'),note:'画面のない行き先。予定先・理由・戻る手段を示す',props:{heading:true,narrow:bind('narrow')},slots:{
   title:[{part:'VacancyTitle',of:'Text.HeadingLarge',props:{lines:'Keep'},children:[words(bind('name'))]}],
   children:[{part:'VacancyBody',of:'Frame.Primary',initialFocus:bind('landing'),appearance:{Container:{HeightMode:'Fill',Scroll:'Vertical',Align:'Center',Justify:'Center',Gap:'L6'}},children:[
    // 状態の表示は、置いた枠の高さを埋める。戻る操作を押し出したり押し縮めたりしないよう、表示だけの枠に入れる。
    {part:'VacancyGroup',of:'Frame.Primary',appearance:{Container:{Align:'Center',Gap:'L6'}},children:[
     {part:'VacancyNote',of:'Frame.Primary',children:[{part:'VacancyState',of:'StateView.Primary',props:{kind:bind('vacancy.kind'),message:bind('vacancy.message'),description:bind('vacancy.advice')}}]},
     {part:'ChosenRun',of:'Text.BodyMedium',when:present('chosenRun'),children:[words(str('Workbench.Shell.ChosenRun',{task:bind('chosenRun.task'),attempt:bind('chosenRun.attempt')}))]},
     {part:'ReturnRow',of:'Frame.Primary',when:present('back'),props:{keepClear:true},appearance:{Container:{WidthMode:'Hug'}},children:[{part:'Return',of:'Button.Secondary',props:{onClick:event('enter',bind('back.id'))},children:[words(bind('back.label'))]}]}
    ]}
   ]}]
  }}
 ]},
 {part:'ProfileDialog',of:'Dialog.Primary',when:all(not(equals('access.stage','SignIn')),present('profile')),props:{title:places.profile,open:bind('profileOpen'),closeOnBack:true,cancel:event('closeProfile'),reopen:event('openProfile',bind('profileInside'))},children:[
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
