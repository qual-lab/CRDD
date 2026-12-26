import {useRef,useState,type ReactNode} from 'react'
import {Tree,TreeGrid,TreeItem,Board,BoardColumn,Container,Timeline,TimelineBar,TimelineMarker,Dependency,DependencyNode,ProgressBar,BarChart,LineChart,Legend,LegendItem,WorkTreeItem,WorkCard,WorkDependencyItem,type WorkProgress,StateView,Badge,Identifier,Text,branchIds,type TreeColumn,type BoardLane,type DependencyView,type DependencyHandle,type ZoomState,ZoomControl,type BarChartVariant,type BadgeState,type LegendMarker,type ProgressTone,type Series} from '@design'
import type {Key} from './catalog.ts'
import type {Comparison as Plan} from './variants.tsx'
// Tree・Board・Timeline・Dependency・Charts の見本。架空の展示会の準備のデータで、製品の画面・文言・遷移と業務の意味は持たない。
// 汎用の部品の見本は汎用の部品だけで組み立て、Custom の部品（Work Tree Item・Work Card・Work Dependency Item）は自身のページと画面で確かめる。
// Variations は縦軸を Variant（と比べる対象・選択・開閉）、横軸を状態または状況とし、すべて実物で描く。Preview は操作できる最小の見本。
const noop=()=>{}
const day=(m:number,d:number)=>Date.UTC(2026,m-1,d)/86400000
const today=day(4,15)
const md=(d:number)=>{const x=new Date(d*86400000);return (x.getUTCMonth()+1)+'/'+x.getUTCDate()}
type Status='完了'|'進行中'|'確認待ち'|'遅れ'|'未着手'
const meaning:Record<Status,BadgeState>={完了:'Success',進行中:'Accent',確認待ち:'Warning',遅れ:'Error',未着手:'Muted'}
type W={id:string;label:string;group?:boolean;status?:Status;owner?:string;start?:number;end?:number;milestone?:boolean;children?:W[];parent?:string}
const entry=(id:string,label:string,status:Status,start:number|undefined,end:number|undefined,owner='山田'):W=>({id,label,status,owner,...(start!==undefined?{start}:{}),...(end!==undefined?{end}:{})})
const plan:W[]=[{id:'G-1',label:'展示会の準備',group:true,end:day(4,30),milestone:true,children:[
 {id:'G-2',label:'会場の手配',group:true,status:'確認待ち',start:day(4,6),end:day(4,24),children:[
  entry('A-11','会場の候補を比べる','完了',day(4,6),day(4,8)),
  entry('A-12','会場を予約する','確認待ち',day(4,9),day(4,16),'佐藤'),
  entry('A-13','備品の一覧を作る','完了',day(4,8),day(4,12),'鈴木'),
  entry('A-14','搬入の段取りを決める','未着手',day(4,17),day(4,21)),
  entry('A-15','当日の配置図を作る','未着手',undefined,day(4,24),'佐藤')]},
 {id:'G-3',label:'案内の準備',group:true,status:'進行中',start:day(4,13),end:day(4,28),children:[
  entry('A-16','案内文を下書きする','進行中',day(4,13),day(4,18),'鈴木'),
  entry('A-17','申込みの受付を用意する','遅れ',day(4,16),day(4,20)),
  {id:'G-4',label:'追加の確認',group:true,status:'未着手',children:[]}]}]}]
const orphan:W[]=[entry('A-20','予算を最終確認する','未着手',day(4,20),day(4,22),'—')]
const long='当日の受付で使う名札と配布資料の部数を、申込みの最終人数に合わせて数え直す'
function deep(n:number):W[]{let node:W=entry('A-'+(300+n),'第'+n+'階層の項目','未着手',day(4,14),day(4,18));for(let i=n-1;i>0;i--)node={id:'L-'+i,label:'第'+i+'階層',group:true,children:[node]};return [node]}
const flat=(l:readonly W[],parent?:string):W[]=>l.flatMap(n=>[parent?{...n,parent}:n,...flat(n.children??[],n.id)])
type Scene='すべて閉じる'|'展開'|'検索で親なし'|'最上位の葉'|'1件'|'深い階層'|'長い名前'|'0件'|'取得失敗'
// 展開は開いた枝と閉じた枝を同じ見本で示す（すべて展開・すべて折り畳みは Timeline の操作で確かめる）。
const scenes:Scene[]=['すべて閉じる','展開','検索で親なし','最上位の葉','1件','深い階層','長い名前','0件']
// Preview は開いた枝と閉じた枝が両方見える「展開」から始める。
const previewScenes=['展開',...scenes.filter(x=>x!=='展開')]
function data(scene:Scene):{items:W[];open:string[]}{
 switch(scene){
 case 'すべて閉じる':return {items:plan,open:[]}
 case '展開':return {items:plan,open:['G-1','G-2']}
 case '検索で親なし':return {items:flat(plan).filter(n=>!n.group&&n.label.includes('作る')||n.id==='A-12').map(n=>({...n,children:[]})),open:[]}
 case '最上位の葉':return {items:[...plan,...orphan],open:['G-1']}
 case '1件':return {items:[entry('A-11','会場の候補を比べる','完了',day(4,6),day(4,8))],open:[]}
 case '深い階層':return {items:deep(6),open:branchIds(deep(6))}
 case '長い名前':return {items:[{...plan[0]!,children:[{...plan[0]!.children![0]!,label:long,children:[{...entry('A-12',long,'確認待ち',day(4,9),day(4,16),'佐藤')}]}]}],open:['G-1','G-2']}
 case '0件':case '取得失敗':return {items:[],open:[]}
 default:return {items:plan,open:branchIds(plan)}
 }
}
const empty=(scene:Scene)=>scene==='取得失敗'?<StateView kind="Failure" message="計画を取得できません。"/>:<StateView kind="Empty" message="表示する項目はありません。"/>
const status=(n:W)=>n.status&&<Badge variant="Dot" state={meaning[n.status]}>{n.status}</Badge>
const columns:TreeColumn<W>[]=[
 {id:'name',label:'名称',render:r=><Text variant="BodyLarge" weight={r.node.group?'Medium':undefined}>{r.node.label}</Text>},
 {id:'id',label:'ID',width:'64px',hideBelow:480,render:r=><Identifier value={r.node.id}/>},
 {id:'status',label:'状態',width:'100px',render:r=>status(r.node)},
 {id:'owner',label:'担当',width:'64px',hideBelow:560,render:r=>r.node.owner},
 {id:'due',label:'期限',width:'66px',hideBelow:395,render:r=>r.node.end!==undefined?md(r.node.end):'—'}]
const schedule=(n:W)=>({start:n.start,end:n.end,milestone:n.milestone})
// 各見本の幅。比べる見本の幅をそろえ、狭い幅の見本は別の状況として示す。
const box=(w:number,h:number|undefined,x:ReactNode)=><div style={{inlineSize:w,maxInlineSize:'100%',blockSize:h,display:'flex',flexDirection:'column',minBlockSize:0}}>{x}</div>
function TreeView({scene,initial='A-12'}:{scene:Scene;initial?:string}){
 const {items,open}=data(scene),[selected,select]=useState(initial)
 return <Tree label="準備の階層" items={items} defaultExpanded={open} selected={selected} select={select} empty={empty(scene)}/>
}
function GridView({scene,width=520}:{scene:Scene;width?:number}){
 const {items,open}=data(scene),[selected,select]=useState('A-12')
 return box(width,260,<TreeGrid label="準備の一覧" items={items} columns={columns} defaultExpanded={open} selected={selected} select={select} empty={empty(scene)}/>)
}
// Board の見本のカード。汎用の Container（選べる Card）に名称・ID・補足を並べる（Work Card は自身のページで確かめる）。
const cardOf=(n:W,selected:boolean,select:()=>void)=><Container key={n.id} variant="Card" selectable label={n.label} selected={selected} select={select}><Text variant="BodyLarge" weight="Medium">{n.label}</Text><Identifier value={n.id}/><Text variant="BodySmall">{n.owner+(n.end!==undefined?' · '+md(n.end):'')}</Text></Container>
const lanesOf=(items:readonly W[],selected:string,select:(id:string)=>void,only?:Status[]):BoardLane[]=>(['未着手','進行中','確認待ち','遅れ','完了'] as Status[]).map(s=>({id:s,title:s,
 empty:<StateView kind="Empty" message="この状態の項目はありません。"/>,
 items:(only&&!only.includes(s)?[]:flat(items).filter(n=>!n.group&&n.status===s)).map(n=>cardOf(n,selected===n.id,()=>select(n.id)))}))
function BoardView({scene,width=760}:{scene:'通常'|'空の列'|'狭い幅'|'0件';width?:number}){
 const [selected,select]=useState('A-12'),[expanded,set]=useState<string[]>(['確認待ち'])
 const lanes=lanesOf(scene==='0件'?[]:plan,selected,select,scene==='空の列'?['確認待ち','完了']:undefined)
 return box(scene==='狭い幅'?360:width,scene==='狭い幅'?520:300,<Board label="状態ごとの項目" lanes={lanes} expanded={expanded} toggle={id=>set(e=>e.includes(id)?e.filter(x=>x!==id):[...e,id])}/>)
}
function TimelineView({scene,width=720}:{scene:'日'|'週'|'全期間'|'0件'|'長い名前';width?:number}){
 const {items,open}=(scene==='0件'?data('0件'):scene==='長い名前'?data('長い名前'):{items:plan,open:branchIds(plan)}),[selected,select]=useState('A-12')
 return box(width,330,<Timeline label="準備の日程" items={items} defaultExpanded={open} selected={selected} select={select} today={today}
  render={r=><Text variant="BodyLarge" weight={r.node.group?'Medium':undefined}>{r.node.label}</Text>}
  schedule={schedule} empty={empty('0件')} initialUnit={scene==='週'?'week':scene==='全期間'?'all':'day'} key={scene}/>)
}
// 依存の見本。A-11→A-12→A-14→A-15、A-13→A-14。A-16 は独立。A-13 は A-12 の後続ではない。
const nodes=['A-11','A-12','A-13','A-16','A-14','A-15'].map(id=>flat(plan).find(n=>n.id===id)!)
const links=[['A-11','A-12'],['A-12','A-14'],['A-13','A-14'],['A-14','A-15']] as const
const items=nodes.map(n=>({id:n.id,label:n.label,meta:<><Identifier value={n.id}/>{status(n)}</>}))
type DependencyScene='選択なし'|'選択あり'|'経路だけ'|'範囲外の依存'|'選択が表示の外'|'縦方向'|'複数の図'|'大きな図'|'0件'
export const dependencyScenes:DependencyScene[]=['選択なし','選択あり','経路だけ','範囲外の依存','選択が表示の外','縦方向','複数の図','大きな図','0件']
// 大きな図：横に長い連鎖。全体表示が下限（25%）を下回っても全体が収まる。
const many=Array.from({length:60},(_,i)=>({id:'C-'+(i+1),label:'工程 '+(i+1)}))
const chainLinks=many.slice(1).map((n,i)=>[many[i]!.id,n.id] as const)
/** 複数の図を1組の Zoom Control で操作する。焦点・ポインターが入った図が対象になり、他の図の倍率・位置は変えない。 */
function DependencyGroups({width}:{width:number}){
 const a=useRef<DependencyHandle>(null),b=useRef<DependencyHandle>(null),[active,activate]=useState<'a'|'b'>('a')
 const [zoom,setZoom]=useState<Record<'a'|'b',ZoomState>>({a:{value:100,min:25,max:200,fit:false},b:{value:100,min:25,max:200,fit:false}})
 const [selected,select]=useState<string|null>('A-12'),target=active==='a'?a:b,z=zoom[active]
 const group=(id:'a'|'b',ref:typeof a,label:string)=><div style={{flex:1,minHeight:0,display:'flex',flexDirection:'column',outline:active===id?'2px solid var(--Semantic-Base-Accent-Default-Color)':undefined}}>
  <Text variant="BodySmall">{label}</Text>
  <Dependency label={label} items={items} edges={links} selected={selected} select={select} zoomTools={false} control={ref} zoom={v=>setZoom(o=>({...o,[id]:v}))} activate={()=>activate(id)} initialDirection="horizontal"/></div>
 return box(width,560,<div style={{display:'flex',flexDirection:'column',gap:8,height:'100%'}}>
  <Container gap="L4" align="Center"><ZoomControl label={'対象の図の表示倍率（'+(active==='a'?'上':'下')+'の図）'} value={z.value} min={z.min} max={z.max} change={p=>target.current?.zoomTo(p)} fit={()=>target.current?.fit()}/><Text variant="BodySmall">対象：{active==='a'?'上の図':'下の図'}</Text></Container>
  {group('a',a,'準備の依存（上）')}{group('b',b,'準備の依存（下）')}</div>)
}
function DependencyView({scene,width=760}:{scene:DependencyScene;width?:number}){
 if(scene==='複数の図')return <DependencyGroups width={width}/>
 if(scene==='大きな図')return box(width,380,<Dependency label="長い連鎖の依存" items={many} edges={chainLinks} select={()=>{}} initialDirection="horizontal" legend={null}/>)
 return <DependencySingle key={scene} scene={scene} width={width}/>
}
function DependencySingle({scene,width}:{scene:DependencyScene;width:number}){
 // 「選択が表示の外」は利用側の絞り込みで選択（A-12）が外れた状態。reveal で利用側が絞り込みを解除する。
 const [selected,select]=useState<string|null>(scene==='選択なし'?null:'A-12'),[filtered,setFiltered]=useState(scene==='選択が表示の外')
 const shown=scene==='0件'?[]:filtered?items.filter(i=>i.id!=='A-12'):items
 return box(width,scene==='0件'?160:380,<Dependency label="準備の依存" items={shown} edges={links} selected={selected} select={select} pathOnly={scene==='経路だけ'} reveal={()=>setFiltered(false)}
  external={scene==='範囲外の依存'?[{id:'x1',direction:'in',text:'受付の人員を決める B-07',go:noop},{id:'x2',direction:'out',text:'片付けを手配する B-12',go:noop}]:[]}
  empty={<StateView kind="Empty" message="依存のある項目はありません。"/>} initialDirection={scene==='縦方向'?'vertical':'horizontal'} key={scene}/>)
}
// Charts。状態の意味色（完了＝Success、進行中＝Accent、確認待ち＝Warning、遅れ＝Error、未着手＝Muted）は利用側が系列に渡す。
const cssVar=(name:string)=>'var(--Semantic-Base-'+name+'-Color)'
export const statusSeries:Series[]=[{id:'done',label:'完了',color:cssVar('Functional-Success')},{id:'running',label:'進行中',color:cssVar('Accent-Default')},
 {id:'waiting',label:'確認待ち',color:cssVar('Functional-Warning')},{id:'blocked',label:'遅れ',color:cssVar('Functional-Error')},{id:'idle',label:'未着手',color:cssVar('Structural-Muted')}]
const autoSeries:Series[]=['会場','案内','備品','受付','片付け'].map((label,i)=>({id:'s'+i,label}))
type Data='通常'|'0件'|'取得失敗'|'すべて0'
const barData=(d:Data,variant:BarChartVariant)=>d==='取得失敗'?null:d==='0件'?[]:['4月','5月','6月'].map((label,i)=>({id:'o'+i,label,
 values:Object.fromEntries((variant==='Primary'?autoSeries.slice(0,1):variant==='Grouped'?autoSeries.slice(0,3):statusSeries).map((s,j)=>[s.id,d==='すべて0'?0:[[6,3,2,1,4],[2,5,1,0,3],[1,0,0,0,9]][i]![j]!]))}))
function Bars({variant,data:d,width=360,orientation='horizontal'}:{variant:BarChartVariant;data:Data;width?:number;orientation?:'horizontal'|'vertical'}){
 const series=variant==='Primary'?autoSeries.slice(0,1):variant==='Grouped'?autoSeries.slice(0,3):statusSeries
 return box(width,undefined,<BarChart label="月ごとの項目" variant={variant} orientation={orientation} series={series} data={barData(d,variant)} track={variant==='Primary'} axis={variant!=='PercentStacked'} values unit="件"
  empty={<StateView kind="Empty" message="集計する項目はありません。"/>} failure={<StateView kind="Failure" message="集計を取得できません。"/>}
  legend={colors=>variant!=='Primary'&&<Legend label="系列">{series.map(s=><LegendItem key={s.id} variant="Square" label={s.label} color={colors[s.id]}/>)}</Legend>}/>)
}
const linePoints=(d:Data|'欠測あり')=>d==='取得失敗'?null:d==='0件'?[]:['4/8','4/10','4/12','4/14','4/16','4/18','4/20'].map((x,i)=>({x,values:{plan:d==='すべて0'?0:[10,25,40,55,70,85,100][i]!,actual:d==='すべて0'?(i<=4?0:null):d==='欠測あり'&&i===2?null:i<=4?[8,20,31,44,60][i]!:null}}))
function Lines({data:d,width=480}:{data:Data|'欠測あり';width?:number}){
 const series=[{id:'plan',label:'計画',dashed:true},{id:'actual',label:'実績',until:4}]
 return box(width,undefined,<LineChart label="完了した項目の割合" series={series} points={linePoints(d)} observed={4} max={100} unit="%"
  empty={<StateView kind="Empty" message="推移を描く記録はありません。"/>} failure={<StateView kind="Failure" message="推移を取得できません。"/>}
  legend={colors=><Legend label="系列">{series.map(s=><LegendItem key={s.id} variant="Line" dashed={s.dashed} label={s.label} color={colors[s.id]}/>)}</Legend>}/>)
}
/** 見本を持つ部品。 */
export const structureKeys=new Set<Key>(['Tree','TreeItem','TreeGrid','Board','BoardColumn','Timeline','TimelineBar','TimelineMarker','Dependency','DependencyNode','ProgressBar','BarChart','LineChart','Legend','LegendItem','WorkTreeItem','WorkCard','WorkDependencyItem'])
/** Preview の切替。長い名前などの内容はデータとして Preview だけで確かめる。 */
export const structureOptions:Partial<Record<Key,Record<string,string[]>>>={
 Tree:{状況:previewScenes},TreeGrid:{状況:previewScenes},Timeline:{単位:['日','週','全期間'],状況:['通常','長い名前','0件']},Board:{状況:['通常','空の列','狭い幅','0件']},
 Dependency:{状況:dependencyScenes},BarChart:{Variant:['Primary','Grouped','Stacked','PercentStacked'],向き:['横','縦'],状況:['通常','0件','取得失敗','すべて0']},
 LineChart:{状況:['通常','欠測あり','0件','取得失敗','すべて0']},ProgressBar:{色:['Default','Success','Warning','Error'],状況:['進行中','0%','100%','算出不能']},
 Legend:{Variant:['Primary','Vertical','Spread'],内容:['件数','0を含む','長い名前']},TimelineMarker:{Variant:['Primary','Milestone']},
 TreeItem:{Variant:['Primary','Grid','Timeline','Base']},WorkCard:{内容:['標準','長い名前']},WorkDependencyItem:{初期表示:['閉じる','目標を開く'],表示幅:['標準','狭い幅']}
}
type C=Record<string,string>
/** Preview。操作できる最小の見本。 */
export function StructurePreview({item,c}:{item:Key;c:C}){
 switch(item){
 case 'Tree':return box(320,undefined,<TreeView scene={(c.状況??'展開') as Scene}/>)
 case 'TreeGrid':return <GridView scene={(c.状況??'展開') as Scene} width={640}/>
 case 'TreeItem':return <ItemPreview variant={(c.Variant??'Primary') as 'Primary'}/>
 case 'Board':case 'BoardColumn':return <BoardView scene={(item==='BoardColumn'?'狭い幅':c.状況??'通常') as '通常'}/>
 case 'WorkCard':return <CardPreview work long={c.内容==='長い名前'}/>
 case 'WorkTreeItem':return <WorkGridView/>
 case 'WorkDependencyItem':return <DependencyTree key={c.初期表示} open={c.初期表示==='目標を開く'} width={c.表示幅==='狭い幅'?360:720}/>
 case 'Timeline':return <TimelineView scene={(c.状況==='通常'?c.単位??'日':c.状況) as '日'} width={760}/>
 case 'TimelineBar':return <TrackPreview/>
 case 'TimelineMarker':return <TrackPreview marker={(c.Variant??'Primary') as 'Primary'}/>
 case 'Dependency':case 'DependencyNode':return <DependencyView scene={(item==='DependencyNode'?'選択あり':c.状況??'選択あり') as '選択あり'} width={860}/>
 case 'ProgressBar':return box(360,undefined,progress((c.色??'Default') as ProgressTone,c.状況??'進行中'))
 case 'BarChart':return <Bars variant={(c.Variant??'Stacked') as BarChartVariant} data={(c.状況??'通常') as Data} orientation={c.向き==='縦'?'vertical':'horizontal'} width={420}/>
 case 'LineChart':return <Lines data={(c.状況??'通常') as Data}/>
 case 'Legend':return <LegendPreview variant={(c.Variant??'Primary') as 'Primary'} content={c.内容??'件数'}/>
 case 'LegendItem':return <LegendPreview variant="Primary" content="件数"/>
 default:return null
 }
}
const progress=(tone:ProgressTone,s:string)=><ProgressBar title="確認済み" tone={tone} total={s==='算出不能'?0:30} done={s==='算出不能'?null:s==='0%'?0:s==='100%'?30:19}/>
function ItemPreview({variant}:{variant:'Primary'|'Grid'|'Timeline'|'Base'}){
 const [selected,select]=useState('a'),[open,set]=useState(true),[focus,move]=useState('a')
 // Base は開いたときに子の行の代わりに行の下の内容を示す。
 const rows=[{id:'b',depth:0,expandable:true,expanded:open,label:'案内の準備'},...(open&&variant!=='Base'?[{id:'a',depth:1,expandable:false,expanded:false,label:'案内文を下書きする'},{id:'c',depth:1,expandable:false,expanded:false,label:'申込みの受付を用意する'}]:[]),...(variant==='Base'?[{id:'a',depth:0,expandable:false,expanded:false,label:'案内文を下書きする'}]:[])]
 return <ItemFrame variant={variant}>{rows.map(r=><TreeItem key={r.id} variant={variant} row={r} label={r.label} selected={selected===r.id} focused={focus===r.id} select={()=>{move(r.id);select(r.id)}} toggle={()=>set(!open)}
  cells={variant==='Grid'?[<Badge key="s" variant="Dot" state="Accent">進行中</Badge>]:undefined}
  schedule={variant==='Timeline'?<TimelineBar start={r.id==='b'?.1:.3} end={r.id==='b'?.9:.6} startText="4/13" endText="4/18"/>:undefined}
  {...(variant==='Base'?{below:baseBelow}:{})}>{variant==='Base'?<BaseLine label={r.label} branch={r.expandable}/>:r.label}</TreeItem>)}</ItemFrame>
}
// Base の行の中の配置と、開いたときに行の下に出す内容。汎用の部品（Text・Badge）だけで組み立てる。
const BaseLine=({label,branch}:{label:string;branch:boolean})=><span style={{display:'flex',alignItems:'baseline',gap:8,flex:'1 1 auto',minWidth:0}}><Text variant="BodyLarge" weight={branch?'Medium':undefined}>{label}</Text>{branch&&<Badge variant="Dot" state="Accent">進行中</Badge>}</span>
const baseBelow=<div style={{padding:'4px 8px 8px 32px'}}><Text variant="BodySmall">行の下に置く内容（図・説明など）。行の選択・状態の表示には含めない。</Text></div>
function ItemFrame({variant,children}:{variant:'Primary'|'Grid'|'Timeline'|'Base';children:ReactNode}){
 return variant==='Grid'?<div role="treegrid" aria-label="見本" className="tree-grid" style={{inlineSize:360,'--tree-columns':'minmax(0,1fr) 96px'} as React.CSSProperties}>{children}</div>
  :variant==='Timeline'?<div role="treegrid" aria-label="見本" className="timeline" style={{inlineSize:420,'--timeline-name':'190px'} as React.CSSProperties}>{children}</div>
  :<div role="tree" aria-label="見本" style={{inlineSize:280}}>{children}</div>
}
// 作業の見本の ID。内部のキー（選択・開閉・関係に使う）と、利用者に見せる表示用の ID（正式な形）を分ける。
const shown:Record<string,string>={ms1:'MLS-000001',obj21:'OBJ-000021',obj22:'OBJ-000022',t182:'TSK-000182',t184:'TSK-000184',t185:'TSK-000185',t186:'TSK-000186',t190:'TSK-000190',t191:'TSK-000191'}
const idOf=(key:string)=>shown[key]??key
function CardPreview({long:longName=false}:{work?:boolean;long?:boolean}){
 const [selected,select]=useState('t184'),name=longName?workLong:'初期描画を短縮'
 return <div style={{display:'grid',gap:8,inlineSize:240}}>{['t184','t185'].map(key=><WorkCard key={key} identifier={idOf(key)} name={key==='t184'?name:'計測ログを共通化'} meta={key==='t184'?'佐藤 · 4/16':'鈴木 · 4/12'} attention={key==='t184'?'判断待ち':undefined} selected={selected===key} select={()=>select(key)}/>)}</div>
}
// Work Tree Item の見本。Custom の部品なので、作業の階層（Milestone・Objective・Task）のデータで Tree Grid の名称の列に置く。列を持つ行なので Variant は Grid を明示する。
type Work={id:string;label:string;level:'Milestone'|'Objective'|'Task';status?:string;children?:Work[]}
const workPlan:Work[]=[{id:'ms1',label:'春の公開',level:'Milestone',children:[{id:'obj21',label:'検索結果をすぐに表示する',level:'Objective',status:'判断待ち',children:[
 {id:'t182',label:'計測条件を定義',level:'Task',status:'完了'},{id:'t184',label:'初期描画を短縮',level:'Task',status:'判断待ち'},{id:'t185',label:'計測ログを共通化',level:'Task',status:'完了'}]}]}]
const workMeaning:Record<string,BadgeState>={完了:'Success',判断待ち:'Warning'}
const workLong='公開前の確認として、検索結果の初期表示と大容量の資料の読込みを同じ条件で計測し直す'
function WorkGridView(){
 const [selected,select]=useState('t184')
 return box(640,260,<TreeGrid label="作業の一覧" items={workPlan} defaultExpanded={['ms1','obj21']} selected={selected} select={select} columns={[
  {id:'name',label:'名称',render:r=><WorkTreeItem variant="Grid" name={r.node.label} identifier={idOf(r.node.id)} level={r.node.level}/>},
  {id:'status',label:'状態',width:'110px',render:r=>r.node.status&&<Badge variant="Dot" state={workMeaning[r.node.status]??'Neutral'}>{r.node.status}</Badge>}]}/>)
}
// Work Dependency Item の見本。Tree の Base で Milestone・Objective の見出しを並べ、Objective を開くと行の下に依存の図（Dependency）を置く。
// 図の中の Task を選ぶと、閉じた祖先の行に「選択を含む」印を残す（trail）。図の位置・倍率・向きは Objective ごとに保持する（memory）。
// 進み具合の値は利用側が数えて渡す。Milestone の完了数は未算出（null）の例とし、0% と区別する。
type Group={id:string;label:string;level:'Milestone'|'Objective';status?:{label:string;meaning:BadgeState};count:string;attention?:string;progress?:WorkProgress;children?:Group[]}
const groups:Group[]=[{id:'ms1',label:'春の公開',level:'Milestone',status:{label:'計画中',meaning:'Accent'},count:'2 目標',attention:'判断待ち 1',progress:{title:'完了',done:1,total:2,unit:'目標'},children:[
 {id:'obj21',label:'検索結果をすぐに表示する',level:'Objective',status:{label:'進行中',meaning:'Accent'},count:'4 タスク',attention:'判断待ち 1',progress:{title:'完了',done:2,total:4,unit:'タスク'}},
 {id:'obj22',label:'資料の読込みを安定させる',level:'Objective',status:{label:'実行終了',meaning:'Success'},count:'2 タスク',progress:{title:'完了',done:2,total:2,unit:'タスク',tone:'Success'}}]}]
const tasks:Record<string,{id:string;label:string;status:string}[]>={obj21:[{id:'t182',label:'計測条件を定義',status:'完了'},{id:'t184',label:'初期描画を短縮',status:'判断待ち'},{id:'t185',label:'計測ログを共通化',status:'完了'},{id:'t186',label:'結果を比べる',status:'未着手'}],
 obj22:[{id:'t190',label:'読込みの再試行を整理',status:'完了'},{id:'t191',label:'失敗時の表示を確認',status:'完了'}]}
const taskLinks:Record<string,readonly (readonly [string,string])[]>={obj21:[['t182','t184'],['t184','t186'],['t185','t186']],obj22:[['t190','t191']]}
const taskMeaning:Record<string,BadgeState>={完了:'Success',判断待ち:'Warning',未着手:'Muted'}
/** 見出しの比較に使う場面。長い名前・未算出（値が分からない）を同じ見出しで示す。 */
const headingOf=(level:'Milestone'|'Objective',scene:string):Group=>{const g=level==='Milestone'?groups[0]!:groups[0]!.children![0]!
 return scene==='長い名前'?{...g,label:g.label+'（'+workLong+'）'}:scene==='未算出'?{...g,progress:{...g.progress!,done:null}}:g}
const heading=(g:Group)=><WorkDependencyItem identifier={idOf(g.id)} name={g.label} level={g.level} status={g.status} count={g.count} attention={g.attention} progress={g.progress}/>
/** 開いた Objective の下（Tree Item / Base の本文、treeitem の外）に依存図を置く。倍率は図の外の1組の Zoom Control で、焦点・ポインターが入った図を操作する。 */
function DependencyTree({open,width=720}:{open:boolean;width?:number}){
 const [selected,select]=useState<string>('obj21'),memory=useRef(new Map<string,DependencyView>()).current
 const owner=Object.keys(tasks).find(k=>tasks[k]!.some(t=>t.id===selected))
 const handles=useRef(new Map<string,DependencyHandle|null>()).current,[active,activate]=useState<string>('obj21')
 const [zoom,setZoom]=useState<Record<string,ZoomState>>({}),z=zoom[active]??{value:100,min:25,max:200,fit:false}
 const title=groups[0]!.children!.find(g=>g.id===active)?.label??''
 return box(width,undefined,<div style={{display:'grid',gap:8}}>
  <Container gap="L4" align="Center"><ZoomControl label={'依存の表示倍率（'+title+'）'} value={z.value} min={z.min} max={z.max} change={p=>handles.get(active)?.zoomTo(p)} fit={()=>handles.get(active)?.fit()}/><Text variant="BodySmall">対象：{title}</Text></Container>
  <Tree variant="Base" label="依存関係のまとまり" items={groups} defaultExpanded={open?['ms1','obj21']:['ms1']} selected={selected} select={select}
  folds={n=>n.level==='Objective'} {...(owner?{trail:['ms1',owner]}:{})}
  render={r=>heading(r.node)}
  below={r=>r.node.level==='Objective'?<div style={{blockSize:240,display:'flex',flexDirection:'column',paddingBlock:8}}><Dependency label={r.node.label+'の依存'} items={tasks[r.node.id]!.map(t=>({id:t.id,label:t.label,meta:<><Identifier value={idOf(t.id)}/><Badge variant="Dot" state={taskMeaning[t.status]??'Neutral'}>{t.status}</Badge></>}))}
   edges={taskLinks[r.node.id]!} selected={owner===r.node.id?selected:null} select={select} initialDirection="horizontal" memory={memory} memoryId={r.node.id}
   zoomTools={false} control={h=>{handles.set(r.node.id,h)}} zoom={v=>setZoom(o=>({...o,[r.node.id]:v}))} activate={()=>activate(r.node.id)}/></div>:undefined}/></div>)
}
function TrackPreview({marker}:{marker?:'Primary'|'Milestone'}){
 const [view,set]=useState<[number,number]>([0,1])
 return <div style={{display:'grid',gap:8,inlineSize:360}}>
  <div className="tools">{([[0,1],[.4,1],[0,.4]] as [number,number][]).map(w=><button key={w.join()} aria-pressed={view.join()===w.join()} onClick={()=>set(w)}>{w[0]===0&&w[1]===1?'全体':w[0]>0?'後半':'前半'}</button>)}</div>
  <Track>{marker?<TimelineMarker variant={marker} at={.3} window={view} dateText="4/12" label="期限"/>:<TimelineBar start={.2} end={.7} window={view} startText="4/10" endText="4/20" label="期間"/>}</Track></div>
}
const Track=({children}:{children:ReactNode})=><div className="tree-item-schedule" style={{position:'relative',blockSize:32,inlineSize:'100%',background:'var(--Semantic-Base-Structural-Raised-Color)'}}>{children}</div>
function LegendPreview({variant,content}:{variant:'Primary'|'Vertical'|'Spread';content:string}){
 const [pick,set]=useState<string|null>(null)
 const counts=content==='0を含む'?[12,0,3,0,5]:[12,4,3,1,5]
 return <div style={{inlineSize:content==='長い名前'?260:420,display:'grid',gap:8}}><Legend label="状態の内訳" variant={variant}>{statusSeries.map((s,i)=><LegendItem key={s.id} variant="Square" label={content==='長い名前'?s.label+'（展示会の当日までに確認する項目）':s.label} value={counts[i]} color={s.color}
  disabled={counts[i]===0} select={()=>set(s.label)}/>)}</Legend><output>{pick?'絞り込み：'+pick:'項目を押すと絞り込みます'}</output></div>
}
/** Variations。縦軸は Variant（と比べる対象・選択・開閉）、横軸は状態または状況。見出しは結合しない。 */
export function structurePlan(item:Key):Omit<Plan,'layout'>&{layout:'matrix'}|undefined{
 const cols=(label:string,values:readonly string[])=>({label,values:values.map(v=>({id:v,label:v}))})
 const one=[{id:'Primary',label:'Primary'}]
 switch(item){
 case 'Tree':return {layout:'matrix',rows:one,columns:cols('状況',scenes),render:(_,c)=>box(260,undefined,<TreeView scene={c.id as Scene}/>)}
 case 'TreeGrid':return {layout:'matrix',rows:one,columns:cols('状況',['展開','最上位の葉','深い階層','長い名前','0件','狭い幅']),render:(_,c)=><GridView scene={(c.id==='狭い幅'?'展開':c.id) as Scene} width={c.id==='狭い幅'?380:520}/>}
 case 'Board':return {layout:'matrix',rows:one,columns:cols('状況',['通常','空の列','狭い幅','0件']),render:(_,c)=><BoardView scene={c.id as '通常'}/>}
 case 'BoardColumn':return {layout:'matrix',targetLabel:'開閉',rows:[{id:'fixed',label:'Primary',target:'開閉なし'},{id:'closed',label:'Primary',target:'開閉あり',expansion:'OFF'},{id:'open',label:'Primary',target:'開閉あり',expansion:'ON'}],
  columns:cols('状況',['カードあり','0件','多数（列の中で送る）']),render:(r,c)=>{const n=c.id==='0件'?0:c.id==='カードあり'?2:9
   return box(240,c.id==='多数（列の中で送る）'?260:undefined,<BoardColumn id="w" title="確認待ち" count={n} collapsible={r.id!=='fixed'} expanded={r.id!=='closed'} toggle={noop} empty={<StateView kind="Empty" message="この状態の項目はありません。"/>}>
    {Array.from({length:n},(_,i)=>cardOf(entry('A-'+(12+i),i?'確認する項目 '+(i+1):'会場を予約する','確認待ち',undefined,day(4,16),'佐藤'),false,noop))}</BoardColumn>)}}
 case 'Timeline':return {layout:'matrix',rows:one,columns:cols('状況',['日','週','全期間','長い名前','0件']),render:(_,c)=><TimelineView scene={c.id as '日'} width={640}/>}
 case 'TimelineBar':{
  const cases:[string,number,number,[number,number]][]=[['範囲内',.2,.6,[0,1]],['同じ日',.4,.4,[0,1]],['前から続く',.1,.5,[.3,1]],['後へ続く',.5,.9,[0,.7]],['両側へ続く',.1,.9,[.3,.7]],['範囲より前',.05,.2,[.4,1]],['範囲より後',.8,.95,[0,.5]]]
  return {layout:'matrix',rows:one,columns:cols('状況',cases.map(x=>x[0])),render:(_,c)=>{const [,a,b,w]=cases.find(x=>x[0]===c.id)!
   return <div style={{inlineSize:180}}><Track><TimelineBar start={a} end={b} window={w} startText="4/10" endText="4/20" label={c.id}/></Track></div>}}}
 case 'TimelineMarker':{
  const cases:[string,number,[number,number]][]=[['範囲内',.5,[0,1]],['範囲より前',.1,[.4,1]],['範囲より後',.9,[0,.5]]]
  return {layout:'matrix',rows:[{id:'Primary',label:'Primary'},{id:'Milestone',label:'Milestone'}],columns:cols('状況',cases.map(x=>x[0])),render:(r,c)=>{const [,a,w]=cases.find(x=>x[0]===c.id)!
   return <div style={{inlineSize:180}}><Track><TimelineMarker variant={r.id as 'Primary'} at={a} window={w} dateText="4/12" label={r.id==='Milestone'?'節目':'期限'}/></Track></div>}}}
 case 'Dependency':return {layout:'matrix',rows:one,columns:cols('状況',dependencyScenes),render:(_,c)=><DependencyView scene={c.id as '選択なし'} width={720}/>}
 case 'ProgressBar':return {layout:'matrix',targetLabel:'色',rows:(['Default','Success','Warning','Error'] as ProgressTone[]).map(t=>({id:t,label:'Primary',target:t})),columns:cols('状況',['進行中','0%','100%','算出不能']),
  render:(r,c)=>box(260,undefined,progress(r.id as ProgressTone,c.id))}
 case 'BarChart':return {layout:'matrix',rows:(['Primary','Grouped','Stacked','PercentStacked'] as const).map(v=>({id:v,label:v})),columns:cols('状況',['通常','0件','取得失敗','すべて0']),
  render:(r,c)=><Bars variant={r.id as BarChartVariant} data={c.id as Data} width={300}/>}
 case 'LineChart':return {layout:'matrix',rows:one,columns:cols('状況',['通常','欠測あり','0件','取得失敗','すべて0']),render:(_,c)=><Lines data={c.id as Data} width={380}/>}
 case 'Legend':return {layout:'matrix',rows:(['Primary','Vertical','Spread'] as const).map(v=>({id:v,label:v})),columns:cols('状況',['件数','0を含む','長い名前']),
  render:(r,c)=><LegendPreview variant={r.id as 'Primary'} content={c.id}/>}
 // 注意の有無と種類を行、名称の長さと置き場所の幅を列にする。選択の表示は Container（Card）のもので、Work Card は選択の Token を持たない。
 case 'WorkCard':return {layout:'matrix',targetLabel:'注意',rows:[['標準','なし'],['判断待ち','判断待ち'],['受入','受入'],['先行待ち','先行待ち']].flatMap(([k,label])=>(['OFF','ON'] as const).map(on=>({id:k+':'+on,label:'Primary',target:label,selection:on}))),columns:cols('名称・幅',['標準','長い名前','狭い幅']),
  render:(r,c)=>{const [k,on]=r.id.split(':');return <div style={{inlineSize:c.id==='狭い幅'?150:220}}><WorkCard identifier={idOf('t184')} name={c.id==='長い名前'?workLong:'初期描画を短縮'} meta="佐藤 · 4/16" attention={k==='標準'?undefined:k} selected={on==='ON'} select={noop}/></div>}}
 // 見出しの状態だけを比べる。開閉・選択・焦点は Tree Item（Base）が持ち、選択を含む印は閉じた枝だけに出す。
 // 長い名前・未算出・狭い幅は閉じた枝の見出しで示し、進み具合・状態・件数・判断待ちが切れずに読めることを確かめる。
 case 'WorkDependencyItem':return {layout:'matrix',targetLabel:'階層',rows:(['Milestone','Objective'] as const).map(k=>({id:k,label:'Primary',target:k})),columns:cols('状況',['未選択','選択中','選択を含む（閉じた枝）','長い名前','未算出','狭い幅']),
  note:'Tree Item の Base の中に置く。選択を含む印は、閉じた枝の中（行の下の依存の図など）に選択があるときの左端の印で、背景は変えない。進み具合の値は利用側が渡し、未算出は 0% として描かない。',
  render:(r,c)=>{const level=r.id as 'Milestone',g=headingOf(level,c.id)
   return <div role="tree" aria-label="見本" style={{inlineSize:c.id==='狭い幅'?280:460}}><TreeItem variant="Base" row={{id:g.id,depth:level==='Milestone'?0:1,expandable:true,expanded:false}} selected={c.id==='選択中'} contains={c.id==='選択を含む（閉じた枝）'} focused select={noop} toggle={noop}>
    {heading(g)}</TreeItem></div>}}
 // Variant を行にし、それぞれの置き場所の行（Tree Item の同じ Variant）の中に置いて比べる。Grid だけの値が Primary・Timeline に出ないことを並べて確かめる。
 case 'WorkTreeItem':return {layout:'matrix',targetLabel:'階層',rows:(['Primary','Grid','Timeline'] as const).flatMap(v=>(['Milestone','Objective','Task'] as const).map(k=>({id:v+':'+k,label:v,target:k}))),columns:cols('構成',['名称と識別子','状態つき','状態と補足','長い名前']),
  render:(r,c)=>{const [v,k]=r.id.split(':') as ['Primary'|'Grid'|'Timeline','Milestone'|'Objective'|'Task']
   const key=k==='Milestone'?'ms1':k==='Objective'?'obj21':'t184',name=c.id==='長い名前'?workLong:k==='Milestone'?'春の公開':k==='Objective'?'検索結果をすぐに表示する':'初期描画を短縮'
   // Grid は状態を列に置くため status を渡さない。
   const item=<WorkTreeItem variant={v} level={k} name={name} identifier={idOf(key)} {...(c.id!=='名称と識別子'&&c.id!=='長い名前'&&v!=='Grid'?{status:{label:'判断待ち',meaning:'Warning' as BadgeState}}:{})} {...(c.id==='状態と補足'?{supplement:'試行 2'}:{})}/>
   return <ItemFrame variant={v}><TreeItem variant={v} row={{id:'a',depth:k==='Milestone'?0:k==='Objective'?1:2,expandable:k!=='Task',expanded:false}} label={name} selected={false} focused={false} select={noop} toggle={noop}
    cells={v==='Grid'?[c.id==='名称と識別子'?<span key="s"/>:<Badge key="s" variant="Dot" state="Warning">判断待ち</Badge>]:undefined}
    schedule={v==='Timeline'?<TimelineBar start={.2} end={.7} startText="4/13" endText="4/18"/>:undefined}>{item}</TreeItem></ItemFrame>}}
 default:return undefined
 }
}
/** 状態を持つ小型の部品の見本（specimens の状態の表で使う）。 */
export const marker=(variant:LegendMarker,display:boolean,disabled:boolean)=><LegendItem variant={variant} label={variant==='Arrow'?'その他の依存':'完了'} value={variant==='Arrow'?undefined:disabled?0:12} color={variant==='Arrow'?undefined:statusSeries[0]!.color} disabled={disabled} {...(display?{}:{select:noop})}/>
export function treeItemCell(variant:string,on:boolean,open:boolean,leaf:boolean){
 const row={id:leaf?'a':'b',depth:leaf?1:0,expandable:!leaf,expanded:open}
 const v=variant as 'Primary'|'Grid'|'Timeline'|'Base',name=leaf?'案内文を下書きする':'案内の準備'
 return <ItemFrame variant={v}><TreeItem variant={v} row={row} label={name} selected={on} focused select={noop} toggle={noop}
  cells={v==='Grid'?[<Badge key="s" variant="Dot" state="Accent">進行中</Badge>]:undefined}
  schedule={v==='Timeline'?<TimelineBar start={.2} end={.7} startText="4/13" endText="4/18"/>:undefined}
  {...(v==='Base'?{below:baseBelow}:{})}>{v==='Base'?<BaseLine label={name} branch={!leaf}/>:name}</TreeItem>
  {open&&v!=='Base'&&<TreeItem variant={v} row={{id:'c',depth:1,expandable:false,expanded:false}} label="申込みの受付を用意する" selected={false} focused={false} select={noop} toggle={noop} cells={v==='Grid'?[<Badge key="s" variant="Dot" state="Error">遅れ</Badge>]:undefined}
   schedule={v==='Timeline'?<TimelineBar start={.4} end={.8} startText="4/16" endText="4/20"/>:undefined}>申込みの受付を用意する</TreeItem>}</ItemFrame>
}
// 比較の見本は 212×80 の置き場所に置く（項目自身には大きさを持たせない）。
export const dependencyNodeCell=(on:boolean,down:boolean)=><div style={{inlineSize:212,blockSize:80}}><DependencyNode id="A-12" label="会場を予約する" meta={<><Identifier value="A-12"/><Badge variant="Dot" state="Warning">確認待ち</Badge></>} selected={on} downstream={down} focused/></div>
