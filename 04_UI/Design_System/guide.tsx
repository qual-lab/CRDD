import {defaultMode,brands,BrandScope} from '@design'
import {useLayoutEffect,useState,useRef,type CSSProperties,type ReactNode} from 'react'
import {MainContent,Badge,useBrand,Button,IconButton,Icon,Container,SplitPane,ListItem,AttentionItem,ChangedFileItem,List,StateView,Identifier,Tabs,Timeline,TextField,TextCount,Select,FilterBar,ExecutionMonitor,DiffViewer,ProgressBar,Dialog,useSplitPane,ListMultiSelection,scope,choose,bulk,Application,PageHeader,Divider,type Selection,type Mode,themes,names} from '@design'
import {catalog} from './catalog.ts'

/** ワークスペースの候補。種別（Direct・Isolation）は一覧の補足と、Select の外側の Badge に示す。 */
const spaces=[{id:'main',name:'メイン',supplement:'Direct'},{id:'表示検証',name:'ui-perf',supplement:'Isolation'},{id:'権限なし',name:'閲覧権限なし',disabled:true}]
const jobs=[
 ['結果一覧の表示を高速化','判断待ち','1.8 秒 → 0.8 秒','初回表示が目標の1秒以内になりました。低速回線の結果を確認して、次の工程に進めるか判断します。','通常回線 0.8 秒','低速回線 1.6 秒'],
 ['条件を保存して再利用','実行中','8 / 12 件','担当者と期間の保存を検証しています。','保存後の再表示 8 件','端末をまたぐ確認 残り4件'],
 ['出力ファイルの列を整理','完了','6 / 6 件','見出しとデータの対応を確認しました。','列の順序を確認','日付と数値の書式を確認'],
 ['検索対象を見直す','判断待ち','候補 2 案','過去の記録も検索対象に含めるか判断します。','現在の資料 18 件','保管中の資料 34 件'],
 ['空の一覧に次の操作を表示','実行中','2 / 3 件','条件解除への導線を確認しています。','絞り込み後 2 件','初回 1 件'],
 ['依頼の通知先を整理','完了','4 / 4 件','対象の担当者だけに通知します。','送信 4 件','重複 0 件']
] as const
const screens={work:'計画と作業',summary:'サマリー',git:'ソース管理'} as const
type Screen=keyof typeof screens
const areas={
 top:['Title Bar','対象と環境','リポジトリと作業先の種別を真っ先に確認。全機能に効く操作だけを置きます。固定・共有時に1つ。狭幅では先頭に機能メニューの入口を置きます。',["Application","Popover"]],
 side:['Function Bar','機能の移動','現在地と移動先。機能内の表示切替と分けます。固定の1列。狭幅では外し、同じ機能群を Title Bar のメニューから選びます。',["Application","Popover"]],
 main:['Main Contents','仕事の範囲','機能ごとに1面。2つの情報を独立して読む場合は分割だけを使い、選択で右が変わる場合に一覧と詳細を組み合わせます。',["Application","MainContent"]],
 header:['Page Header','表示と操作','1面に1つ固定。タイトル、任意の表示切替、更新、詳細の開閉、別タブの順。全幅時は開閉位置を空け、詳細で分割に戻します。',["Application"]],
 filter:['Filter Area','対象を絞る','必要なときだけ固定。共通条件と件数はパネル外。独立した一覧には各見出し内へ繰り返し置きます。',["MainContent"]],
 list:['Primary Pane','一覧の操作','探す一覧ごとに1つ。見出しを固定し本文だけをスクロール。日程や階層に替えても同じ対象と条件を保持します。',["MainContent"]],
 detail:['Detail Pane','根拠と判断','必要なときだけ。対象と次の操作を固定し、根拠は独立して読みます。全幅から同じ位置に復帰。右が計画のときは選択に連動させません。',["MainContent"]],
 overlay:['Overlay','編集の保護','随時表示。短い補足は焦点を奪わず、メニューは起点の近くに。入力を失う確認は背景を操作不可にし、取消・Escで元の操作に戻します。',["Dialog","Popover"]]
} as const
type Area=keyof typeof areas
const keys=Object.keys(areas) as Area[]
const pages=(window as Window & {visualPages?:{id:string;path:string;lead?:string;uses?:string[]}[]}).visualPages??[]
const root=document.body.dataset.part==='Concept'?'':document.body.dataset.key?'../../':'../'
function part(key:string){
 const c=catalog.find(x=>x.key===key)
 return c&&<a key={key} href={root+c.path}>{c.name} <small>{key}</small></a>
}
function useRemember<T extends string>(key:string,choices:readonly T[],initial:T){
 const name='guide:'+location.pathname+':'+key
 const [state,set]=useState(()=>{if(key==='layout'&&new URLSearchParams(location.search).has('sample'))return initial;try{const v=sessionStorage.getItem(name) as T;return choices.includes(v)?v:initial}catch{return initial}})
 return [state,(v:T)=>{set(v);try{sessionStorage.setItem(name,v)}catch{}}] as const
}
// 方式全体の依存と、選択した領域に配置する部品を区別する。
const shellParts:Record<Area,string[]>={
 top:['TitleBar','Icon','Select','Badge','Divider','IconButton','Menu','ExecutionMonitor'],side:['FunctionBar','IconButton','Avatar'],main:['Container','Splitter'],
 header:['PageHeader','Tabs','IconButton'],filter:['FilterBar','TextField','Select'],
 list:['List','TreeGrid','Timeline','Board','Dependency'],detail:['Text','DiffViewer','Button','IconButton'],
 overlay:['Menu','FormGroup','Button']
}
export function MapGuide(){
 const [active,pick]=useRemember('area',keys,'main')
 useLayoutEffect(()=>{const a=location.hash.slice(1).replace(/^area-/,"") as Area;if(keys.includes(a))pick(a)},[])
 const lead=(key:string)=>pages.find(n=>n.id===key)?.lead
 return <><p className="guide-legend">▣ 画面の領域　→ 選べるパターンと選ぶ理由（併用可）　◇ パターンが構成部品として直接使う部品　· 領域に置く代表部品は、パターンの構成部品とは別の候補です。</p>
 <div className="route-head"><b>画面の領域</b><b>パターンと選ぶ理由</b><b>直接の利用関係（構成部品）</b></div>
 <div className="route-map">{keys.map((a,i)=>{
 const [name,label,,patterns]=areas[a]
 return <div key={a} id={"area-"+a} data-active={a===active} style={{"--rows":patterns.length+1} as CSSProperties}>
 <button aria-pressed={a===active} onClick={()=>{pick(a);history.replaceState(history.state,"","#area-"+a);window.dispatchEvent(new CustomEvent("sample-anchor",{detail:"area-"+a}))}}>{i+1}　{label}<small>▣ {name}</small></button>
 {patterns.map(p=><div className="route-pair" key={p}><div className="route-reason"><span>→ {part(p)}</span><small>{lead(p)}</small></div>
 <div className="route-uses">◇ {pages.find(n=>n.id===p)?.uses?.length?pages.find(n=>n.id===p)?.uses?.map(part):<small>構成部品の記載なし</small>}</div></div>)}
 <div className="route-examples"><b>領域に置く代表部品</b>{shellParts[a].map(part)}</div>
 </div>})}</div>
 <p aria-live="polite"><b>{areas[active][0]}</b>　{areas[active][2]}</p></>
}
/** 作業領域（Container の Panel）。見出しは固定し、本文だけがスクロールする。行を端まで並べるため本文の余白を持たない。 */
function Pane({label,header,children}:{label:string;header:ReactNode;children:ReactNode}){
 return <Container variant="Panel" label={label} header={header} scroll="Vertical" padding="None" gap="None">{children}</Container>
}
const paths=['render.ts','search.ts','filter.ts','index.css','table.ts','report.ts','sort.ts','colors.ts','panel.ts','title.ts','summary.ts','assets.ts']
function Changes({selected,set,open,q,find}:{q:string;find:(q:string)=>void;selected:Selection;set:(s:Selection)=>void;open:()=>void}){
 const [multi,toggle]=useState<Record<string,boolean>>({src:true})
 const ids=paths.filter(x=>x.includes(q))
 function section(group:string,title:string,subset:string[]){
  const shown=ids.filter(x=>subset.includes(x))
  const {active,hidden}=scope(selected,group,shown)
  return <Pane label={title} header={<><b>{title}</b><TextCount selected shown={active.length} total={shown.length}/>{hidden>0&&<small>対象外 {hidden} 件</small>}
   <ListMultiSelection count={shown.length} selected={active.length} on={!!multi[group]} change={v=>{toggle({...multi,[group]:v});if(!v&&selected.group===group)set({group,ids:active.slice(0,1)})}} apply={v=>set(bulk(selected,group,shown,v))}/></>}>
   <List label={title} empty={<StateView kind="NoResults" message="条件に一致する変更はありません。"/>}>{shown.map(path=><ChangedFileItem key={path} kind="Modified" path={'src/'+path} selected={active.includes(path)} select={()=>{set(choose(selected,group,path,!!multi[group]));if(!multi[group])open()}}/>)}</List>
  </Pane>
 }
 return <div className="change-stack"><FilterBar query={q} set={find} shown={ids.length} total={paths.length} label="変更ファイルを検索"/>
 {section('index','ステージ済み',paths.slice(6))}{section('src','未ステージ',paths.slice(0,6))}</div>
}
function Scene({id,screen,narrow,area,jump,restricted}:{restricted:boolean;id:Mode;screen:Screen;narrow:boolean;area:Area|'source-filter'|undefined;jump:(s:Screen)=>void}){
 const brand=useBrand()
 const [localTheme,setTheme]=useState<Mode>(),[manage,openManage]=useState('')
 useLayoutEffect(()=>setTheme(undefined),[id])
 const themesForBrand=Object.entries(brands[brand]!.themes).map(([id,t])=>({id,name:t.name}))

 const params=new URLSearchParams(location.search)
 const [repo,switchRepo]=useState(params.get('repo')==='長い名前'?'長い名前':'公開準備'),[space,switchSpace]=useState(params.get('space')==='main'?'main':'表示検証')
 const activeTheme=themesForBrand.some(x=>x.id===localTheme)?localTheme??id:id
 const [query,find]=useState(''),[filter,limit]=useState('全状態'),[view,change]=useState<'list'|'date'>('list')
 const [file,search]=useState(''),[selected,set]=useState<Selection>({group:'src',ids:['render.ts','search.ts']})
 const [pick,chooseJob]=useState(()=>{const i=Number(new URLSearchParams(location.search).get('job'));return jobs[i]?i:0}),job=jobs[pick]!
 const [attention,chooseWaiting]=useState(pick===3?3:0)
 const toEvidence=useRef(false),stage=useRef<HTMLDivElement>(null)
 const [checks,mark]=useState<number[]>([]),[stamp,update]=useState(0),[modal,showModal]=useState(false)
 const {view:display,show}=useSplitPane(narrow)
 const restore=useRef<HTMLButtonElement>(null),origin=useRef<HTMLElement|null>(null)
 const summary=screen==='summary',work=screen==='work'
 const right=summary?'計画':'詳細'
 const open=()=>{if(narrow){origin.current=document.activeElement as HTMLElement;show('detail')}}
 useLayoutEffect(()=>{
  if(area==='detail'&&(narrow||display==='list'))show('detail')
  if((area==='list'||area==='source-filter')&&display==='detail')show('both')
 },[narrow,area])
 useLayoutEffect(()=>{if(narrow&&display==='detail')restore.current?.focus({preventScroll:true});else if(narrow&&display==='list'&&origin.current){
   const row=origin.current.isConnected?origin.current:stage.current?.querySelector<HTMLElement>('.zone-list .list-item[aria-pressed=true]')
   row?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'});origin.current=null
  }},[display,narrow])
 const result=jobs.map((_,i)=>i).filter(i=>(filter==='全状態'||filter===jobs[i]![1])&&(jobs[i]![0]+' OBJ-0000'+(i+21)).toLowerCase().includes(query.toLowerCase()))
 const expand=narrow?<Button ref={restore} onClick={()=>show('list')}>{summary?'状況へ':'一覧へ'}</Button>:<IconButton label={display==='detail'?'分割に戻す':right+'を全幅で表示'} onClick={()=>show(display==='detail'?'both':'detail')}><Icon variant="Small" icon={display==='detail'?'split':'maximize'}/></IconButton>
 const rows=(ids:number[])=>ids.map(i=>{
 const [name,status]=jobs[i]!
 const select=()=>{if(summary)chooseWaiting(i);else{chooseJob(i);open()}}
 return summary?<AttentionItem key={i} due={i===0?'Overdue':i===1?'Today':'Later'} deadline={'4月'+(15+i)+'日'} references={['OBJ-0000'+(i+21)]} title={name} supporting={status} selected={attention===i} select={select}/>
 :<ListItem key={i} title={name} supporting={'OBJ-0000'+(i+21)+'　 ·　4月'+(15+i)+'日'} trailing={<Badge variant="Dot" state={status==='完了'?'Success':status==='判断待ち'?'Warning':'Accent'}>{status}</Badge>} selected={pick===i} select={select}/>})
 const left=summary?<Pane label="状況" header={<strong>今日の状況</strong>}><div className="inset">
 <b>春号の公開準備</b><p>結果一覧の初回表示が目標に届きました。公開前に2件の判断が必要です。</p>
 <strong className="needs-action">判断待ち　2</strong></div>{rows([0,3])}<div className="inset"><Button onClick={()=>{
  if(!result.includes(attention)){find('');limit('全状態')}
  chooseJob(attention);toEvidence.current=true;origin.current=narrow?document.activeElement as HTMLElement:null;jump('work')
 }}>{!result.includes(attention)&&'絞り込みを解除して'}選んだ目標の根拠を見る</Button></div></Pane>
 :work?<Pane label="目標" header={<><strong>4月の公開準備</strong><span className="grow"/><small>{view==='date'?'日程・期間':'状態'}</small></>}>
 {view==='date'&&result.length?<Timeline label="公開予定" today={Date.UTC(2026,3,15)/86400000} items={result.map(i=>({id:String(i),label:jobs[i]![0]}))} schedule={n=>({start:Date.UTC(2026,3,11+Number(n.id))/86400000,end:Date.UTC(2026,3,15+Number(n.id))/86400000})} render={r=>r.node.label} selected={String(pick)} select={id=>{chooseJob(Number(id));open()}}/>:rows(result)}{!result.length&&<div className="notice">条件に合う目標はありません</div>}</Pane>
 :<Changes selected={selected} set={set} open={open} q={file} find={search}/>
 const detail=summary?<Pane label="計画" header={<><strong>推進中のマイルストーン</strong><span className="grow"/>{expand}</>}>
 <div className="inset"><small>4月30日 公開予定</small><h3>必要な結果をすぐに見つけられる</h3><ProgressBar title="完了した目標" done={2} total={jobs.length}/><p>残りは判断待ち2件と実行中2件。公開の可否は受入後に判定します。</p></div></Pane>
 :work&&!result.includes(pick)?<Pane label="目標の詳細" header={<><strong>目標の詳細</strong><span className="grow"/>{expand}</>}>
 <div className="inset"><p>選択中の目標は絞り込みの対象外です。</p><Button onClick={()=>{find('');limit('全状態')}}>条件を解除して表示</Button></div></Pane>
 :work?<Pane label="目標の詳細" header={<><Identifier value={'OBJ-0000'+(pick+21)}/><Badge variant="Dot" state={job[1]==='判断待ち'?'Warning':job[1]==='完了'?'Success':'Accent'}>{job[1]}</Badge><span className="grow"/>{expand}</>}>
 <div className="inset"><h3>{job[0]}</h3><p>{job[3]}</p>
 <div className="evidence"><small>検証結果　4月15日 10:20</small><b>{job[2]}</b></div>
 <h4>判断の根拠</h4>{job.slice(4).map(t=><p key={t}>・{t}</p>)}
 {job[1]==='判断待ち'&&<Button variant="primary" onClick={()=>showModal(true)}>{checks.includes(pick)?'回答を確認':'判断に回答'}</Button>}</div></Pane>
 :<DiffViewer group={selected.group} header={<Container width="Fill" justify="SpaceBetween" align="Center" gap="L4"><strong>{selected.group==='src'?'ステージ → 作業ツリー':'履歴 → ステージ'}</strong>{expand}</Container>} files={selected.ids.filter(x=>x.includes(file)).map(path=>({path,lines:[['const limit = 50','const limit = 100'],[null,'return results.slice(0, limit)']]}))}/>
 const changePage=(v:string)=>{jump(v as Screen);show('both')}
 useLayoutEffect(()=>{show(toEvidence.current&&narrow?'detail':'both');toEvidence.current=false},[screen])
 return <BrandScope id={brand} theme={activeTheme}><div ref={stage} className="system tour" data-brand={brand} data-mode={activeTheme} data-locate={area} data-narrow={narrow}>
 <Application variant="Workbench" narrow={narrow} label={screens[screen]}
 functionBarContent={{items:(['summary','work','git'] as const).map(key=>({id:key,label:screens[key],icon:key,current:key===screen})),select:changePage}}
 titleBarContent={{leading:<>
 <Container gap="L2">{!narrow&&<Icon variant="Small" icon="repo"/>}<Select variant="Plain" label="リポジトリ" value={repo} change={switchRepo} {...restricted?{}:{manage:()=>openManage('リポジトリ')}} options={[{id:'公開準備',name:'Atlas'},{id:'長い名前',name:'表示検証用の長いリポジトリ名と追加資料'}]}/></Container>
 <Divider variant="Vertical" length="Fixed" size="1lh"/>
 <Container gap="L2">{!narrow&&<Icon variant="Small" icon="workspace"/>}<Select variant="Plain" label="ワークスペース" value={space} change={switchSpace} {...restricted?{}:{manage:()=>openManage('ワークスペース')}} options={spaces}/>{spaces.find(x=>x.id===space)?.supplement&&<Badge>{spaces.find(x=>x.id===space)!.supplement}</Badge>}</Container></>,
  trailing:<><Container gap="L2">{!narrow&&<Icon variant="Small" icon="palette"/>}<Select variant="Plain" label="外観" value={activeTheme} change={x=>setTheme(x as Mode)} options={themesForBrand}/></Container>
 <ExecutionMonitor narrow={narrow} repository={repo==='長い名前'?'表示検証用の長いリポジトリ名と追加資料':'Atlas'} workspaces={spaces.filter(x=>!x.disabled).map(x=>({key:x.id,name:x.name}))} current={space}
  source={{status:'Ready',runs:jobs.flatMap((x,i)=>x[1]==='判断待ち'||x[1]==='実行中'?[{key:'run'+i,workspace:space,task:{key:String(i),display:'TSK-000'+(184+i)},attempt:{key:'attempt'+i,display:'ATM-000001'},title:x[0],state:x[1]==='判断待ち'?'Waiting' as const:'Running' as const,ai:'Codex',phase:x[1]==='判断待ち'?'レビュー':'編集',elapsed:(12+i*7)+'分'}]:[])}}
  note="閲覧できる実行のみ。選ぶとその作業領域の「計画と作業」を開きます。" open={t=>{changePage('work');chooseJob(Number(t.task))}}/></>}}>
 <MainContent panel={work?{id:'guide-view',value:view}:undefined} header={<PageHeader title={<strong>{screens[screen]}</strong>} views={work&&<Tabs label="表示" options={{list:'一覧',date:'日程'}} value={view} set={change} panel="guide-view"/>}
  actions={<><small role="status">{stamp?'更新済み '+stamp:''}</small>
 <IconButton label="更新" onClick={()=>update(stamp+1)}><Icon variant="Small" icon="refresh"/></IconButton>
 {!narrow&&display==='detail'?<span style={{width:'var(--control)'}}/>:display!=='detail'&&<IconButton label={right+(display==='list'?'を開く':'を閉じる')} onClick={()=>{if(narrow)open();else show(display==='list'?'both':'list')}}><Icon variant="Small" icon={display==='list'?'open-detail':'close-detail'}/></IconButton>}
 {!narrow&&<IconButton label="この見本を別タブで開く" onClick={()=>window.open(new URL(location.href.split(/[?#]/)[0]!,location.href).href+'?brand='+encodeURIComponent(brand)+'&theme='+activeTheme+'&repo='+encodeURIComponent(repo)+'&space='+encodeURIComponent(space)+'&sample='+screen+'&job='+(summary?attention:pick)+'#example','_blank','noopener')}><Icon variant="Small" icon="detach"/></IconButton>}</>}/>}
  filter={work?<FilterBar label="目標名・ID" query={query} set={find} shown={result.length} total={jobs.length} reset={query||filter!=='全状態'?()=>{find('');limit('全状態')}:undefined}><Select variant="Compact" label="状態" value={filter} set={limit} options={{全状態:'すべて',判断待ち:'判断待ち',実行中:'実行中',完了:'完了'}}/></FilterBar>:undefined}>
  <SplitPane display={display}><div className="zone-list">{left}</div><div className="zone-detail">{detail}</div></SplitPane></MainContent>
 </Application>
 {manage&&<Dialog title={manage+'管理'} cancel={()=>openManage('')}><p>管理入口と選択は別の操作です。</p><Button onClick={()=>openManage('')}>閉じる</Button></Dialog>}
 {modal&&<Dialog title={job[0]} cancel={()=>showModal(false)}><p>検証結果を受け入れますか？　回答はこの見本内だけに残ります。</p><div className="tools"><Button onClick={()=>showModal(false)}>閉じる</Button><Button variant="primary" onClick={()=>{mark([...checks,pick]);showModal(false)}}>受け入れる</Button></div></Dialog>}
 {area==='overlay'&&<div className="overlay-example">一時表示　／　回答する前に対象と結果を確認します。</div>}
 </div></BrandScope>
}

export function Stage({mode,screen,jump,area,narrow=false,actual=false,restricted=false}:{restricted?:boolean;mode:Mode;screen:Screen;jump:(s:Screen)=>void;area?:Area|'source-filter'|undefined;narrow?:boolean;actual?:boolean}){
 const ref=useRef<HTMLDivElement>(null),[scale,set]=useState(1)
 const w=narrow?360:1120,h=narrow?730:620
 useLayoutEffect(()=>{
  const ro=new ResizeObserver(([r])=>{if(r)set(Math.min(1,r.contentRect.width/w))})
  ro.observe(ref.current!)
  return ()=>ro.disconnect()
 },[w])
 return <div ref={ref} className="stage-wrap"><div style={{width:w,height:h,zoom:actual?1:scale}}>
 <Scene restricted={restricted} id={mode} screen={screen} jump={jump} area={area} narrow={narrow}/></div></div>
}
// デザインコンセプトの注釈は静的 HTML の設計判断一覧（#decisions）を正とし、番号と領域で対応付ける。
const point=(a:Area)=>document.querySelector('#decisions [data-area="'+a+'"] p')?.textContent??''
export function Tour({concept=false,mode=defaultMode}:{concept?:boolean;mode?:Mode}){
 const [restricted,restrict]=useState(false)
 const launch=new URLSearchParams(location.search).get('sample')
 const [screen,jump]=useRemember('layout',Object.keys(screens) as Screen[],launch==='git'||launch==='summary'?launch:'work')
 const [active,pick]=useRemember('pin',keys,'main')
 const [structure,set]=useState(location.hash==='#structure'),[actual,resize]=useState(false),[narrow,phone]=useState(false)
 useLayoutEffect(()=>{
  if(!concept)return
  // 設計判断の一覧から、同じ番号の領域を完成イメージ上に示す。
  const list=document.getElementById('decisions')
  const show=(e:Event)=>{
   const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-area]')
   if(!b)return
   pick(b.dataset.area as Area);set(true)
   document.getElementById('example')?.scrollIntoView({block:'start'})
  }
  list?.addEventListener('click',show)
  return ()=>list?.removeEventListener('click',show)
 },[])
 const choices=keys.filter(x=>!(x==='filter'&&screen==='summary'))
 const a=choices.includes(active)?active:'main'
 const controls=<div className="guide-bar">
 {!concept&&<label>構成 <select value={screen} onChange={e=>jump(e.target.value as Screen)}>{Object.entries(screens).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
 <button aria-pressed={structure} onClick={()=>set(!structure)}>{structure?'完成イメージ':'構造を表示'}</button>
 <button aria-pressed={actual} onClick={()=>resize(!actual)}>{actual?'全体を表示':'原寸で確認'}</button>
 <button aria-pressed={restricted} onClick={()=>restrict(!restricted)}>管理権限なし</button>
 <button aria-pressed={narrow} onClick={()=>phone(!narrow)}>{narrow?'PC幅':'狭幅で操作'}</button></div>
 return <div id={document.body.dataset.part==="Application"?undefined:"example"}>{!concept&&controls}<Stage restricted={restricted} mode={mode} screen={screen} area={structure?(a==='filter'&&screen==='git'?'source-filter':a):undefined} jump={jump} actual={actual} narrow={narrow}/>
 {concept&&controls}<p>検証データ：Atlas ／ ui-perf（分離）とメイン（直接）。選択と判断はこの見本内でのみ有効です。</p>
 <div className="guide-bar">{choices.map(k=><button key={k} aria-pressed={structure&&a===k} onClick={()=>{pick(k);set(true)}}>{keys.indexOf(k)+1}　{areas[k][1]}</button>)}</div>
 <div className="pin-caption" aria-live="polite"><strong>{keys.indexOf(a)+1} ／ {areas[a][0]}</strong>　{concept?point(a):areas[a][2]} {structure&&narrow?'非表示の領域は「PC幅」で確認できます。':''}
 <div>{areas[a][3].map(part)}{shellParts[a].map(part)}<a href={root+"Guidelines/map.html#area-"+a}>構成図で見る →</a></div></div></div>
}
export function ThemeTour(){
 const brand=useBrand(),options=brands[brand]!.themes
 const [big,enlarge]=useState<Mode|null>(null)
 return <div className="theme-scenes">{(Object.keys(options) as Mode[]).map(id=><article id={id} key={id} className={id===big?'big':''}>
 <h2>{options[id]!.name}</h2>
 <div inert><BrandScope id={brand} theme={id}><Stage screen="work" mode={id} jump={()=>{}}/></BrandScope></div>
 <div className="guide-bar"><button aria-pressed={id===big} onClick={()=>enlarge(id===big?null:id)}>{id===big?'縮小':'大きく表示'}</button><a href={'../Tokens/semantic.html'}>割当と差分 →</a></div>
 </article>)}</div>
}
/** 狭い幅の実物。PC幅の見本と独立に操作でき、機能選択・一覧と詳細の往復を確かめる。 */
export function NarrowSample({mode=defaultMode}:{mode?:Mode}){
 const [screen,jump]=useState<Screen>('work')
 return <div className="narrow-sample"><Stage mode={mode} screen={screen} jump={jump} narrow actual/></div>
}
