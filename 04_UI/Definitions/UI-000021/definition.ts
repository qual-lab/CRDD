import {bind,equals,event,messageKinds,messages,nodes,not,raised,repeat,sequence,str,type Placed,type Str,type UIDefinition,type Value} from '@crdd/design'
import type {CrddWorkbenchMethods as Methods,CrddWorkbenchScope as Scope,Detail,Ending,Message,MessageAnswer,Move} from '@ui/Workbench/ui'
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
/** 機能のほかに、画面の中に名前を示す行き先。id は行き先を表す値で、表示する文言とは別に持つ。 */
export const places={
 users:str('Workbench.Function.Users'),
 settings:str('Workbench.Function.Settings'),
 profile:str('Workbench.Function.Profile')
} as const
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
type Place=keyof typeof places
/** 機能のほかの行き先。 */
type Managed='repositories'|'workspaces'
const manage=(to:Managed)=>event('navigate',to)
const place=(id:Place)=>({id,label:places[id]})
/** 答えを受けた変更。同じ確認への二度目の答えで、もう一度動かさない。 */
const answered=new WeakSet<Move>()
/** 見せ終えたことを伝えた知らせ。表示へ反映する前に続けて届いた、二つ目の終わりを使わない。 */
const settled=new WeakSet<Message>()
export default {
 id:'UI-000021',
 namespace:'Workbench',
 inherits:'UI-000024',
 defaultLocale:'ja-JP',
 name:'CrddWorkbench',
 surface:{brand:bind('brand.id'),theme:bind('theme'),narrow:bind('narrow'),locale:bind('locale')},
 interfaces:{
  LeaveGuard:{
   note:'未保存の入力を持つ画面が、離れる前の確認に対応する約束。閲覧だけの画面は対応しない',
   methods:{
    unsaved:{returns:'boolean',note:'未保存の入力があるか'},
    confirmLeave:{note:'失う内容を示して利用者に確かめ、decideLeave で答える'}
   },
   events:{
    decideLeave:{args:['boolean'],note:'confirmLeave への答え。true なら待っていた変更を続け、false なら取り消す。変更が成立するまで、画面は入力を消さない'}
   }
  }
 },
 types:{
  WorkbenchFunction:functions.map(f=>f.id),
  WorkspaceKind:['Direct','Isolation'],
  Workspace:{id:'text',name:'text',kind:'WorkspaceKind'},
  Choice:{id:'text',name:'text'},
  WorkbenchNotice:{text:'str',n:'number'},
  Move:[{to:['function'],id:'text'},{to:['workspace'],id:'text'},{to:['run'],target:'ExecutionMonitor.ExecutionTarget'}],
  Brand:{id:'text',themes:'Choice[]'},
  Detail:{key:'text',value:'text'},
  Ending:['closed','elapsed']
 },
 properties:{
  current:{type:'WorkbenchFunction',note:'現在地の機能。機能ごとに、置く画面を composition の when で決める'},
  sourceModel:{type:'SourceControl.Model',note:'ソース管理の対象。まだ取得していない間も、その状態（status）で渡す'},
  sourceView:{type:'SourceControl.View?',note:'ソース管理の最初の表示。省くと、画面の標準の表示から始める'},
  chosenTheme:{type:'text?',state:true,note:'利用者が選んだ外観。選ぶ前は、起動時の外観（initialTheme）を使う'},
  chosenSpace:{type:'text?',state:true,note:'利用者が選んだ作業領域。選ぶ前は、起動時の作業領域を使う'},
  notice:{type:'WorkbenchNotice',state:true,initial:()=>({text:'',n:0}),note:'共通枠の操作の結果（移れなかった行き先など）。n は、同じ文でも新しい通知と分かるための番号。表示する場所は、置いた画面が決める'},
  pending:{type:'Move?',state:true,resets:['current'],note:'画面の確認を待っている変更'},
  requests:{type:'Message[]',default:[],note:'共通の位置で見せる知らせ。番号は一件ごとに決め、別の知らせに使い回さない。着いた順に、見せるために要る値だけを持つ。どの結果でどの知らせを選ぶかと、有効でなくなった知らせを外すことは、渡す側が決める'},
  narrow:{type:'boolean',condition:'Narrow'},
  brand:{type:'Brand',note:'ブランドと、選べる外観'},initialTheme:'text',
  locale:{type:'text?',note:'文言のロケール。省くと、置いた場所のロケールを使う'},
  repository:'Choice',workspaces:'Workspace[]',initialWorkspace:'text',
  initials:{type:'text',note:'本人の頭文字'},source:'ExecutionMonitor.ExecutionSource',monitorNote:'text',
  ended:{type:'text[]',state:true,default:[],note:'見せ終えたことを伝えた知らせの番号。渡す側が一覧から外す前に、もう一度見せたり伝えたりしない'},
  told:{type:'Message[]',note:'今の作業領域の、まだ見せ終えていない知らせ。別の対象の知らせは見せない',get:({requests,workspace,ended}:Scope)=>requests.filter(x=>x.args.workspace===workspace.id&&!ended.includes(x.id))},
  themes:{type:'Choice[]',get:({brand}:Scope)=>brand.themes},
  name:{type:'str',get:({current}:Scope)=>functions.find(f=>f.id===current)!.label,note:'現在地の機能の名前'},
  theme:{type:'text',get:({chosenTheme,initialTheme}:Scope)=>chosenTheme??initialTheme},
  themeName:{type:'text',get:({themes,theme}:Scope)=>themes.find(x=>x.id===theme)?.name??theme},
  workspace:{type:'Workspace',get:({workspaces,chosenSpace,initialWorkspace}:Scope)=>{
   const id=chosenSpace??initialWorkspace,found=workspaces.find(x=>x.id===id)
   if(!found)throw Error('作業領域がない '+id)
   return found
  }},
  monitored:{note:'実行モニターに並べる作業領域。起動時の作業領域を先頭に置く',get:({workspaces,initialWorkspace}:Scope)=>
   [...workspaces].sort((a,b)=>Number(b.id===initialWorkspace)-Number(a.id===initialWorkspace)).map(x=>({key:x.id,name:x.name}))}
 },
 events:{
  moveTo:{args:['text'],returns:'text?',note:'機能・管理・本人の画面への遷移を、行き先の id で頼む。移れば何も返さず、現在地（current）を替えるかこの UI を外す。移らなければ、知らせる文を返す'},
  openTarget:{args:['ExecutionMonitor.ExecutionTarget'],returns:'text?',note:'選んだ実行の画面への遷移を頼む。答え方は moveTo と同じ'},
  executeSource:{args:['SourceControl.Command'],returns:'boolean',note:'ソース管理の操作の要求。反映まで確かめられたときだけ true を返す。受け付けただけ・断られた・結果が分からないときは false を返す'},
  openSource:{args:['SourceControl.Destination'],returns:'text?',note:'ソース管理から、画面の外の操作・参照を開くよう頼む。開かなかったときに知らせる文を返す。未保存の確認は通さないため、この UI を外して移る場合は、先に unsaved で確かめる'},
  inquireSource:{args:['SourceControl.Inquiry'],returns:'text?',note:'除外の問い合わせ。追加できない理由か、判定の文を返す'},
  settleMessage:{args:['text','Ending'],note:'見せ終えた知らせの番号と、終わり方。利用者が閉じたか、見せておく時間が過ぎたか。渡す側は、次から外す'},
  detach:{args:['Detail[]','text'],note:'画面固有の条件と今の外観で、同じ表示を別に開くよう頼む。開いた後は独立する'}
 },
 methods:{
  navigate:{args:['text'],note:'機能・管理・本人の画面へ移る',run:({current,request}:Methods,id:string)=>{if(id!==current)request({to:'function',id})}},
  changeSpace:{args:['text'],note:'作業領域を変える',run:({workspace,request}:Methods,id:string)=>{if(id!==workspace.id)request({to:'workspace',id})}},
  request:{args:['Move'],note:'未保存の入力があれば画面に確認させ、続ける場合だけ変更する。取り消したときと、続けても移れなかったときは、元の対象・入力・選択を保つ',run:({children,setPending,afterUpdate,proceed}:Methods,move:Move)=>{
   // 確認を提供しない画面と、画面を置いていない機能は、未保存の入力を持たない。
   if(!children.SourceControl?.unsaved()){setPending(undefined);proceed(move);return}
   setPending(move)
   // 画面は受け取った通知で答えるため、待つ変更を通知へ結び付けた後に確認を求める。すぐ答える画面の答えも失わない。
   afterUpdate(()=>children.SourceControl?.confirmLeave())
  }},
  decideLeave:{args:['Move?','boolean'],note:'asked は、確認を求めたときの変更。待っている変更と違う答え（置き換わった確認・別の画面からの遅れた答え）と、二度目の答えは使わない',run:({pending,setPending,proceed}:Methods,asked:Move|undefined,go:boolean)=>{
   if(!pending||asked!==pending||answered.has(pending))return
   answered.add(pending)
   setPending(undefined)
   if(go)proceed(pending)
  }},
  proceed:{args:['Move'],note:'作業領域はこの定義が持つため、ここで替える。ほかの行き先は外へ頼み、移れなかった理由を知らせる',run:({setChosenSpace,setNotice,moveTo,openTarget,notify}:Methods,move:Move)=>{
   // 前の作業領域への通知を、替えた先で示さない。
   if(move.to==='workspace'){setChosenSpace(move.id);setNotice(old=>({...old,text:''}))}
   else notify(move.to==='run'?openTarget(move.target):moveTo(move.id))
  }},
  notify:{args:['text?'],run:({setNotice}:Methods,text:string|undefined)=>{if(text)setNotice(old=>({text,n:old.n+1}))}},
  closeMessage:{args:['MessageAnswer'],run:({settle}:Methods,to:MessageAnswer)=>settle(to.id,'closed')},
  settle:{args:['text','Ending'],note:'一件に一度だけ答える。遅れた答えと、二度目の答えは使わない',run:({requests,ended,setEnded,settleMessage}:Methods,id:string,how:Ending)=>{
   const request=requests.find(x=>x.id===id)
   if(!request||settled.has(request)||ended.includes(id))return
   settled.add(request)
   // 渡す側が外し終えた番号は、もう覚えておかない。
   setEnded([...ended.filter(x=>requests.some(r=>r.id===x)),id]);settleMessage(id,how)
  }},
  changeTheme:{args:['text'],run:({setChosenTheme}:Methods,id:string)=>setChosenTheme(id)},
  openRun:{args:['ExecutionMonitor.ExecutionTarget'],note:'選んだ実行の画面へ移る。いまの画面を離れるため、ほかの移動と同じ確認を通す',run:({request}:Methods,target:ExecutionTarget)=>request({to:'run',target})},
  detachScreen:{args:['Detail[]'],run:({detach,theme}:Methods,details:readonly Detail[])=>detach(details,theme)},
  unsaved:{public:true,returns:'boolean',note:'画面に未保存の入力があるか。起動する側が、ページを離れる前の確認に使う',run:({children}:Methods)=>children.SourceControl?.unsaved()??false}
 },
 composition:{part:'Application',of:'Application.Workbench',props:{
  narrow:bind('narrow'),label:bind('name'),
  titleBarContent:{
   leading:nodes(
    field('Repository','repo',str('Workbench.Entity.Repository'),{
     value:bind('repository.id'),options:[{id:bind('repository.id'),label:bind('repository.name')}],
     onChange:event('navigate'),manage:manage('repositories')
    }),
    {part:'Divider',of:'Divider.Vertical',appearance:{Container:{HeightMode:'Fixed'}}},
    field('Workspace','workspace',str('Workbench.Entity.Workspace'),{
     value:bind('workspace.id'),
     options:repeat({of:bind('workspaces'),as:'x',key:bind('x.id')},{id:bind('x.id'),label:bind('x.name'),supplement:bind('x.kind')}),
     onChange:event('changeSpace'),manage:manage('workspaces')
    },{part:'WorkspaceKind',of:'Badge.Outlined',appearance:{Container:{WidthMode:'Hug'}},children:[{value:bind('workspace.kind')}]})
   ),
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
    {part:'Monitor',of:'ExecutionMonitor.Primary',props:{
     narrow:bind('narrow'),repository:bind('repository.name'),workspaces:bind('monitored'),current:bind('workspace.id'),
     source:bind('source'),note:bind('monitorNote'),onOpen:event('openRun')
    }}
   )
  },
  functionBarContent:{
   items:functions.map(f=>({id:f.id,icon:f.id,label:f.label,current:equals('current',f.id)})),
   secondary:[{...place('users'),icon:'users'},{...place('settings'),icon:'settings'}],
   profile:{...place('profile'),content:nodes({part:'Profile',of:'Avatar.Medium',props:{initials:bind('initials')}})},
   onSelect:event('navigate')
  },
  common:nodes({part:'Messages',of:'MessageArea.Primary',props:{requests:bind('told'),kinds:messageKinds(),onElapsed:event('settle',raised(0),'elapsed')},children:[
   {group:[messages('shownMessage',event('closeMessage',raised(0)))],each:{of:bind('told'),as:'shownMessage',key:bind('shownMessage.id'),only:bind('shown')}}
  ]})
 },children:[{part:'SourceControl',of:'SCR-000021',when:equals('current','git'),supports:['LeaveGuard'],props:{
  workspace:bind('workspace'),narrow:bind('narrow'),notice:bind('notice'),
  model:bind('sourceModel'),initialView:bind('sourceView'),
  execute:event('executeSource'),open:event('openSource'),inquire:event('inquireSource'),
  detach:event('detachScreen'),decideLeave:event('decideLeave',bind('pending'),raised(0))
 }}]}
} satisfies UIDefinition
