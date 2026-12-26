import {useEffect,useLayoutEffect,useRef,useState,type ReactNode,type Ref} from 'react'
import {textProps} from '../Text/formats.ts'
import {Popover} from '../../Components/Popover/Popover.tsx'
import {Dialog} from '../../Components/Dialog/Dialog.tsx'
import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import {Icon} from '../Icon/Icon.tsx'
import {Button} from '../Button/Button.tsx'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Divider} from '../Divider/Divider.tsx'
import {Badge} from '../Badge/Badge.tsx'
import {Identifier} from '../Identifier/Identifier.tsx'
import {ListItem} from '../ListItem/ListItem.tsx'
import {List,type ListSection} from '../List/List.tsx'
import {StateView} from '../StateView/StateView.tsx'
import './execution_monitor.css'
/** 実行の状態。Running は実行中、Waiting は判断待ち。 */
export type ExecutionState='Running'|'Waiting'
/** 一件の実行（試行）。key は内部のキー、display は利用者に見せる表示用の ID（正式な形）。 */
export type ExecutionRun={key:string;workspace:string;task:{key:string;display:string};attempt:{key:string;display:string}
 title:string;state:ExecutionState;ai:string;phase:string;elapsed:string}
/** 選んだ行の行き先。作業領域・Task・試行を区別して渡す。行き先の決定と遷移は利用側が持つ。 */
export type ExecutionTarget={workspace:string;task:string;attempt:string}
/** 一覧の取得結果。Ready のときだけ件数を数え、取得中・取得不能・閲覧範囲外を 0 件として描かない。 */
export type ExecutionSource={status:'Ready';runs:readonly ExecutionRun[]}|{status:'Loading'}|{status:'Failure'}|{status:'Denied'}
export type ExecutionWorkspace={key:string;name:string}
type Props={
 /** リポジトリの表示名。件数はリポジトリ全体で数える。 */
 repository:string
 /** 閲覧できる作業領域。現在の作業領域を先頭に置き、残りは渡した順。 */
 workspaces:readonly ExecutionWorkspace[];current:string
 source:ExecutionSource
 /** 狭い幅では全面の Dialog で開く。PC では Popover。 */
 narrow?:boolean|undefined
 open:(target:ExecutionTarget)=>void
 /** この画面で表示中の試行（行の左端の印で示す）。 */
 shown?:string|undefined
 /** 一覧の下に添える説明（閲覧の範囲や、選んだときの行き先など）。 */
 note?:ReactNode
 /** 見本で開いた状態を並べて比べるときだけ使う（PC の Popover を開いたまま流れの中に置く）。 */
 pinned?:boolean|undefined
}
const title='実行モニター'
const stateLabel:Record<ExecutionState,string>={Running:'実行中',Waiting:'判断待ち'}
const statusLabel={Loading:'取得中',Failure:'取得不能',Denied:'閲覧範囲外'} as const
const tally=(runs:readonly ExecutionRun[])=>({running:runs.filter(r=>r.state==='Running').length,waiting:runs.filter(r=>r.state==='Waiting').length})
const phrase=(c:{running:number;waiting:number})=>c.running||c.waiting?'実行中 '+c.running+'、判断待ち '+c.waiting:'実行・判断待ちなし'
/** 実行中・判断待ちの実行を見渡す入口。Title Bar の trailing に置き、件数を帯に示して、開くと作業領域ごとの一覧を出す。
 *  PC は Popover、狭い幅は全面の Dialog（ブラウザーの戻るで閉じる）で開く。閉じると焦点を入口へ戻し、元の画面の選択・スクロールは変えない。
 *  一覧の取得・閲覧の権限・行き先の決定は利用側が持ち、選んだ行は作業領域・Task・試行を open へ渡す。 */
export function ExecutionMonitor({repository,workspaces,current,source,narrow=false,open,shown,note,pinned=false}:Props){
 const ready=source.status==='Ready',runs=ready?source.runs:[]
 const all=tally(runs),here=tally(runs.filter(r=>r.workspace===current))
 const currentName=workspaces.find(w=>w.key===current)?.name??current
 const status=ready?null:statusLabel[source.status]
 const summary=status?currentName+'：'+status+'\n'+repository+'：'+status:currentName+'：'+phrase(here)+'\n'+repository+'：'+phrase(all)
 const name=title+' · '+summary.replace('\n',' ／ ')
 const face=status?<><Icon variant="Small" icon="monitor"/>{!narrow&&<span {...textProps({variant:'BodyMedium'})}>{status}</span>}</>
  :<><Icon variant="Small" icon="signal"/><b {...textProps({variant:'BodyLarge',weight:'Bold'})} className="execution-monitor-count" data-state="Running">{all.running}</b>
   <Divider variant="Vertical" length="Fixed" size="1lh"/>
   <Icon variant="Small" icon="flag"/><b {...textProps({variant:'BodyLarge',weight:'Bold'})} className="execution-monitor-count" data-state="Waiting">{all.waiting}</b></>
 const trigger=(props:{ref?:Ref<HTMLButtonElement>;onClick:()=>void;'aria-expanded':boolean;'aria-controls'?:string|undefined})=>
  <Tooltip label={summary}>{tip=><button type="button" className="execution-monitor-trigger" data-narrow={narrow} {...(props['aria-expanded']?{}:tip)} {...props} aria-label={name}>
   {face}{!narrow&&<Icon variant="XXSmall" icon="down"/>}</button>}</Tooltip>
 const body=(choose:(target:ExecutionTarget)=>void)=><Body repository={repository} workspaces={workspaces} current={current} source={source} all={all} shown={shown} note={note} choose={choose}/>
 return narrow?<Narrow trigger={trigger} body={body} open={open}/>
  :<Popover label={title} pinned={pinned} trigger={props=>trigger(props)}>{close=><Panel close={close} pinned={pinned}>{body(t=>{close();open(t)})}</Panel>}</Popover>
}
/** PC の Popover の中身。開いたら焦点を閉じる操作へ移す（Esc・外側の操作・閉じる操作は Popover が扱う）。 */
function Panel({close,children,pinned=false}:{close:()=>void;children:ReactNode;pinned?:boolean}){
 const ref=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{if(!pinned)ref.current?.focus({preventScroll:true})},[pinned])
 return <div className="execution-monitor-panel">
  <div className="execution-monitor-header"><Icon variant="Small" icon="monitor"/><strong {...textProps({variant:'BodyLarge',weight:'Semibold'})}>{title}</strong><span className="grow"/>
   <IconButton ref={ref} label={title+'を閉じる'} onClick={close}><Icon variant="Small" icon="close"/></IconButton></div>
  {children}</div>
}
/** 狭い幅の全面表示。開くと履歴を一つ積み、ブラウザーの戻る・Esc・戻る操作で閉じる。行を選んだときは履歴を戻さずに閉じ、積んだ履歴の印を外す。 */
function Narrow({trigger,body,open}:{trigger:(props:{onClick:()=>void;'aria-expanded':boolean})=>ReactNode;body:(choose:(t:ExecutionTarget)=>void)=>ReactNode;open:(t:ExecutionTarget)=>void}){
 const [active,set]=useState(false),back=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  const pop=(e:PopStateEvent)=>set(!!(e.state as {monitor?:boolean}|null)?.monitor)
  window.addEventListener('popstate',pop)
  return ()=>window.removeEventListener('popstate',pop)
 },[])
 // 幅が変わって部品が外れるときは、積んだ印を残さない。
 useEffect(()=>()=>{if((history.state as {monitor?:boolean}|null)?.monitor)history.replaceState(null,'')},[])
 useLayoutEffect(()=>{if(active)back.current?.focus({preventScroll:true})},[active])
 const show=()=>{history.pushState({monitor:true},'');set(true)}
 const hide=()=>{if((history.state as {monitor?:boolean}|null)?.monitor)history.back();else set(false)}
 const transfer=(t:ExecutionTarget)=>{history.replaceState(null,'');set(false);open(t)}
 return <>{trigger({onClick:show,'aria-expanded':active})}
  {active&&<Dialog full title={title} cancel={hide}><div className="execution-monitor-panel" data-narrow="true">
   <div className="execution-monitor-header"><Button ref={back} onClick={hide}><Icon variant="Small" icon="back"/>{title}を閉じる</Button></div>
   {body(transfer)}</div></Dialog>}</>
}
function Body({repository,workspaces,current,source,all,shown,note,choose}:{repository:string;workspaces:readonly ExecutionWorkspace[];current:string;source:ExecutionSource;all:{running:number;waiting:number};shown:string|undefined;note:ReactNode;choose:(t:ExecutionTarget)=>void}){
 const ready=source.status==='Ready'
 const count=(state:ExecutionState,n:number)=><span className="execution-monitor-total"><span {...textProps({variant:'BodySmall'})}>{stateLabel[state]}</span> <b {...textProps({variant:'BodyMedium',weight:'Bold'})} className="execution-monitor-value" data-state={state}>{ready?n:'—'}</b></span>
 const content=source.status==='Loading'?<StateView kind="Loading" message="実行の状況を取得しています。"/>
  :source.status==='Failure'?<StateView kind="Failure" message="実行の状況を取得できません。" description="時間をおいて開き直してください。"/>
  :source.status==='Denied'?<StateView kind="Denied" message="このリポジトリの実行を閲覧する権限がありません。"/>
  :!source.runs.length?<StateView kind="Empty" message="実行中・判断待ちの作業はありません。"/>
  :<List label="作業領域ごとの実行" variant="Section" sections={sections(source.runs,workspaces,current,shown,choose)}/>
 return <><div className="execution-monitor-summary"><Icon variant="Small" icon="repo"/><span {...textProps({variant:'BodyMedium',weight:'Semibold'})} className="execution-monitor-repository">{repository}</span>
  {count('Running',all.running)}{count('Waiting',all.waiting)}</div>
  {content}
  {note!==undefined&&<p {...textProps({variant:'BodySmall'})} className="execution-monitor-note">{note}</p>}</>
}
/** 現在の作業領域を先頭に、実行のある作業領域ごとのまとまりを作る。現在の作業領域は実行がなくても示す。 */
function sections(runs:readonly ExecutionRun[],workspaces:readonly ExecutionWorkspace[],current:string,shown:string|undefined,choose:(t:ExecutionTarget)=>void):ListSection[]{
 const order=[...workspaces.filter(w=>w.key===current),...workspaces.filter(w=>w.key!==current)]
 return order.filter(w=>w.key===current||runs.some(r=>r.workspace===w.key)).map(w=>{const own=runs.filter(r=>r.workspace===w.key)
  return {id:w.key,name:w.name,count:{shown:own.length,total:own.length},...(w.key===current?{extra:<Badge variant="Outlined">現在</Badge>}:{}),
   empty:<StateView kind="Empty" message="この作業領域に実行中・判断待ちの作業はありません。"/>,
   children:own.map(r=><ListItem key={r.key} className="execution-monitor-run" chevron selected={shown===r.attempt.key} select={()=>choose({workspace:r.workspace,task:r.task.key,attempt:r.attempt.key})}
    title={r.title} trailing={<span {...textProps({variant:'BodySmall',weight:'Medium'})} className="execution-monitor-state" data-state={r.state}>{stateLabel[r.state]}</span>}
    supporting={<span className="execution-monitor-detail"><span className="execution-monitor-ids"><Identifier value={r.task.display}/> / <Identifier value={r.attempt.display}/></span>
     <span>{r.ai} / {r.phase}</span><span className="execution-monitor-elapsed"><Icon variant="XXSmall" icon="time"/>{r.elapsed}</span></span>}/>)}})
}
