import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import './workbench.css'
import {Popover,Menu,MenuItem,Avatar,Badge,Divider,Icon,Application,ExecutionMonitor,Select,IconButton,BrandScope,brands,defaultBrand,mode} from '@design'
import {monitorSample} from './sample.ts'
/**
 * UI-000021 CRDD Workbench の共通枠。Application / Workbench（PAT-000006）へ製品固有の中身を入れて完成させる。
 * 外部契約は current（現在地の機能）と children（主領域の中身）の二つだけ。
 * 持つもの：ブランド・外観の初期化と切替、リポジトリ・作業領域の選択と種別（Direct／Isolation）、共通の狭い幅の判定、実行モニター、
 * 機能・管理・本人の入口、別タブの共通の表示条件、未保存の入力がある画面からの離脱の確認の連携。
 * 各画面（SCR）は useWorkbench で共通の状態を読み、Page Header・条件・Main Content の方式と画面固有の状態・操作を持つ。
 */
export type WorkbenchFunction='summary'|'road'|'topics'|'meet'|'files'|'git'
const functionNames:Record<WorkbenchFunction,string>={summary:'サマリー',road:'計画と作業',topics:'トピック',meet:'会議',files:'ファイル',git:'ソース管理'}
export type WorkbenchProps={current:WorkbenchFunction;children:ReactNode}
export type Workspace={id:string;name:string;kind:'Direct'|'Isolation'}
const workspaces:Workspace[]=[{id:'main',name:'メイン',kind:'Direct'},{id:'ui-perf',name:'ui-perf',kind:'Isolation'}]
/** 画面が未保存の入力を持つときの確認。proceed を呼ぶと対象の変更・遷移を続け、呼ばなければ取り消す（元の対象・入力・選択を保つ）。 */
export type LeaveGuard=(proceed:()=>void)=>void
type Guard={dirty:boolean;ask:LeaveGuard}
/** 共通枠の操作の結果（見本で未接続の行き先など）。n は同じ文でも新しい通知と分かるための番号。表示する場所は本文が決める。 */
export type WorkbenchNotice={text:string;n:number}
type Shared={current:WorkbenchFunction;name:string;narrow:boolean;workspace:Workspace;appearance:string;notice:WorkbenchNotice;
 /** 共通の表示条件（ブランド・外観・見本データ）に画面固有の条件を足して別タブで開く。開いた後は独立する。 */
 detach:(screen:Record<string,string>)=>void
 guard:{current:Guard|null}}
const WorkbenchContext=createContext<Shared|null>(null)
/** 共通の状態を読む。CrddWorkbench の children（主領域の中身）の中で呼ぶ。 */
export function useWorkbench(){
 const value=useContext(WorkbenchContext)
 if(!value)throw Error('useWorkbench は CrddWorkbench の中身で使う')
 const {guard:_,...rest}=value
 return rest
}
/** 画面の未保存の判定を共通枠へ渡す。共通枠は作業領域の変更・機能の遷移の前に ask を呼び、閲覧画面への通知と単独表示の離脱の保護にも dirty を使う。 */
export function useLeaveGuard(dirty:boolean,ask:LeaveGuard){
 const value=useContext(WorkbenchContext)
 if(!value)throw Error('useLeaveGuard は CrddWorkbench の中身で使う')
 const {guard}=value
 useEffect(()=>{guard.current={dirty,ask};return ()=>{guard.current=null}})
}
// 共通の起動処理：URL のブランド・外観・見本データを読む。閲覧画面に埋め込まれた場合は未保存の状態を閲覧画面へ通知し、単独表示では離脱を確認する。
const params=new URLSearchParams(location.search)
const requested=params.get('brand')??''
const brand=Object.hasOwn(brands,requested)?requested:defaultBrand
const narrowQuery='(max-width:880px)'
export function CrddWorkbench({current,children}:WorkbenchProps){
 const [appearance,changeAppearance]=useState<string>(mode)
 const [space,switchSpace]=useState('ui-perf')
 const [narrow,resize]=useState(()=>matchMedia(narrowQuery).matches)
 const [notice,post]=useState<WorkbenchNotice>({text:'',n:0}),say=(text:string)=>post(x=>({text,n:x.n+1}))
 const [monitor]=useState(()=>monitorSample(params.get('data')??'standard'))
 const guard=useRef<Guard|null>(null)
 useEffect(()=>{
  const media=matchMedia(narrowQuery),check=()=>resize(media.matches)
  media.addEventListener('change',check)
  return ()=>media.removeEventListener('change',check)
 },[])
 useEffect(()=>{
  const dirty=()=>!!guard.current?.dirty
  if(window!==parent){
   const viewer=window as Window & {installTrialSettings?:(config:{read:()=>{fields:never[];actions:object;dirty:boolean}})=>void}
   viewer.installTrialSettings?.({read:()=>({fields:[],actions:{},dirty:dirty()})})
   return
  }
  const leave=(e:BeforeUnloadEvent)=>{if(dirty()){e.preventDefault();e.returnValue=true}}
  window.addEventListener('beforeunload',leave)
  return ()=>window.removeEventListener('beforeunload',leave)
 },[])
 // 未保存の入力があれば画面に確認させ、続ける場合だけ変更する。
 const leave=(proceed:()=>void)=>{const g=guard.current;if(g?.dirty)g.ask(proceed);else proceed()}
 const changeSpace=(id:string)=>{if(id!==space)leave(()=>switchSpace(id))}
 // この見本の遷移先は未接続。行き先を通知だけする。
 const navigate=(id:string)=>{if(id!==current)leave(()=>say((functionNames[id as WorkbenchFunction]??id)+' · この見本では行き先の画面へ未接続'))}
 const detach=(screen:Record<string,string>)=>{
  const next=new URL(location.pathname.split('/').pop()!,location.href)
  for(const key of ['brand','data','mode'])if(params.has(key))next.searchParams.set(key,params.get(key)!)
  next.searchParams.set('theme',appearance)
  for(const [key,value] of Object.entries(screen))next.searchParams.set(key,value)
  window.open(next.href,'_blank','noopener')
 }
 const workspace=workspaces.find(x=>x.id===space)!
 const themeNames=Object.fromEntries(Object.entries(brands[brand]!.themes).map(([id,o])=>[id,o.name]))
 // 機能群は PC の Function Bar と狭い幅の Title Bar のメニューで同じ一覧を使う（Application / Workbench が組み立てる）。
 const items=(Object.keys(functionNames) as WorkbenchFunction[]).map(id=>({id,icon:id,label:functionNames[id],current:id===current}))
 const secondary=[{id:'ユーザー管理',label:'ユーザー管理',icon:'users' as const},{id:'設定',label:'設定',icon:'settings' as const}]
 const shared:Shared={current,name:functionNames[current],narrow,workspace,appearance,notice,detach,guard}
 return <BrandScope id={brand} theme={appearance}><div className="system crdd-workbench" data-brand={brand} data-mode={appearance} data-narrow={narrow}>
 <WorkbenchContext.Provider value={shared}>
 <Application variant="Workbench" narrow={narrow} label={functionNames[current]}
  titleBarContent={{
   leading:<>
 <span className="workbench-context">{!narrow&&<Icon variant="Small" icon="repo"/>}<Select variant="Plain" label="リポジトリ" value="atlas" options={[{id:'atlas',name:'Atlas'}]} change={navigate} manage={()=>navigate('リポジトリ管理')}/></span>
 <Divider variant="Vertical" length="Fixed" size="1lh"/>
 <span className="workbench-context">{!narrow&&<Icon variant="Small" icon="workspace"/>}<Select variant="Plain" label="ワークスペース" value={space} options={workspaces.map(x=>({id:x.id,name:x.name,supplement:x.kind}))} change={changeSpace} manage={()=>navigate('ワークスペース管理')}/><Badge>{workspace.kind}</Badge></span>
   </>,
   trailing:<>{narrow
   // 狭い幅では外観を図柄だけの入口にし、リポジトリ・作業先の名前の幅を残す（選択中の外観はメニューの現在地で示す）。
   ?<Popover label="外観" trigger={t=><IconButton label={'外観：'+(themeNames[appearance]??appearance)} {...t}><Icon variant="Small" icon="palette"/></IconButton>}>
    {close=><Menu>{Object.entries(themeNames).map(([id,name])=><MenuItem key={id} current={id===appearance} onClick={()=>{close();if(id!==appearance)changeAppearance(id)}}>{name}</MenuItem>)}</Menu>}</Popover>
   :<span className="workbench-context"><Icon variant="Small" icon="palette"/><Select variant="Plain" label="外観" value={appearance} options={Object.entries(themeNames).map(([id,name])=>({id,name}))} change={changeAppearance}/></span>}
 <ExecutionMonitor narrow={narrow} repository="Atlas" workspaces={[{key:'ui-perf',name:'ui-perf'},{key:'main',name:'メイン'}]} current={space} source={monitor}
  note="閲覧できる実行のみ。この見本では行き先の画面へ移りません。" open={t=>say(t.workspace+' · '+t.task+' · '+t.attempt+' · この見本では行き先へ未接続')}/></>}}
  functionBarContent={{items,secondary,profile:{id:'プロフィール',label:'プロフィール',content:<Avatar variant="Medium" initials="YK"/>},select:navigate}}>
 {children}
 </Application>
 </WorkbenchContext.Provider>
 </div></BrandScope>
}
