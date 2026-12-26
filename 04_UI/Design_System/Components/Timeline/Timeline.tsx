import {useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {TreeItem} from '../TreeItem/TreeItem.tsx'
import {TimelineBar} from '../TimelineBar/TimelineBar.tsx'
import {TimelineMarker,type Window} from '../TimelineMarker/TimelineMarker.tsx'
import {SegmentedControl} from '../SegmentedControl/SegmentedControl.tsx'
import {Button} from '../Button/Button.tsx'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import {ExpansionControl} from '../ExpansionControl/ExpansionControl.tsx'
import {useTree,type Expansion} from '../Tree/useTree.ts'
import {branchIds,type TreeNode,type VisibleRow} from '../Tree/model.ts'
import {textProps} from '../Text/formats.ts'
import './timeline.css'
/** 日付は UTC の日数（Date.UTC(...)/86400000）。start と end があれば期間、end だけなら期限、milestone は節目。 */
export type Schedule={start?:number|null|undefined;end?:number|null|undefined;milestone?:boolean|undefined}
export type TimelineUnit='day'|'week'|'all'
const dayMs=86400000,week=['日','月','火','水','木','金','土']
const md=(d:number)=>{const x=new Date(d*dayMs);return (x.getUTCMonth()+1)+'/'+x.getUTCDate()}
const ratios={Small:.39,Medium:.48,Large:.57} as const
/** Tree を時間の軸へ広げる。行は Tree と同じ可視行で、名称の領域（Tree Item の Timeline）と時間の領域が同じ ID・高さ・順序で並ぶ。
 *  日・週・全期間、今日、前後の移動、名称の幅（小／中／大）、すべて展開を持つ。見出しは縦に移動しても上に残し、名称は横に移動しても左に残す。
 *  期間は Timeline Bar、期限は Timeline Marker の Primary、節目は Milestone。日付の範囲は既定でデータと今日から決める。名称の内容は利用側の render。 */
export function Timeline<N extends TreeNode>({label,items,selected,select,render,schedule,today,range,unset='未設定',empty,initialUnit='day',kinds={span:'期間',due:'期限',milestone:'節目'},...expansion}:Expansion&{
 label:string;items:readonly N[];selected?:string|null|undefined;select:(id:string)=>void
 render:(row:VisibleRow<N>)=>ReactNode;schedule:(node:N)=>Schedule|null;today:number
 range?:readonly [number,number]|undefined;unset?:string|undefined;empty?:ReactNode|undefined
 /** 棒・印の読み上げの種類の名前。 */
 kinds?:{span:string;due:string;milestone:string}|undefined
 /** 最初に表示する単位。以後は利用者が切り替える。 */
 initialUnit?:TimelineUnit|undefined}){
 const t=useTree(items,expansion,selected,select)
 const [unit,setUnit]=useState<TimelineUnit>(initialUnit),[ratio,setRatio]=useState<keyof typeof ratios>('Medium')
 const scroll=useRef<HTMLDivElement>(null),[width,measure]=useState(0),[view,setView]=useState<Window>([0,1])
 // 週の1日の幅と、日の目盛りの最小幅は Token（--timeline-week-day・--timeline-tick-min）から最初の描画で一度だけ読む。
 const [metric,setMetric]=useState({week:18,min:24})
 // 範囲：今日とすべての日付の最小−4日 〜 最大＋8日（今日）・＋1日（日付）。
 const [left,right]=useMemo(()=>{
  if(range)return [range[0],range[1]+1]
  const all:number[]=[];const walk=(l:readonly N[])=>{for(const n of l){const s=schedule(n);for(const d of [s?.start,s?.end])if(typeof d==='number')all.push(d);if(n.children)walk(n.children as readonly N[])}};walk(items)
  return [Math.min(today,...all)-4,Math.max(today+8,...all.map(d=>d+1))]
 },[items,range,schedule,today])
 const days=right-left
 useLayoutEffect(()=>{const el=scroll.current;if(!el)return
  const cs=getComputedStyle(el),num=(k:string,d:number)=>parseFloat(cs.getPropertyValue(k))||d
  setMetric({week:num('--timeline-week-day',18),min:num('--timeline-tick-min',24)})
  const ro=new ResizeObserver(([e])=>{if(e)measure(e.contentRect.width)});ro.observe(el);return ()=>ro.disconnect()},[])
 const frozen=Math.round(Math.min(width*.65,ratios[ratio]*Math.min(width,720)))
 const area=Math.max(0,width-frozen)
 const tick=unit==='all'?area/days:unit==='week'?metric.week:area/Math.max(1,Math.min(10,Math.floor(area/metric.min)))
 const shown=Math.max(1,Math.floor(area/Math.max(1,tick)))
 const sync=()=>{const el=scroll.current;if(!el||!tick)return;const a=el.scrollLeft/(tick*days);setView([a,Math.min(1,a+area/(tick*days))])}
 const toToday=()=>{const el=scroll.current;if(el)el.scrollLeft=Math.max(0,(today-left-Math.min(7,Math.floor(shown*.75)))*tick);sync()}
 useLayoutEffect(()=>{if(width)(unit==='all'?sync:toToday)()},[width,unit,ratio])
 const move=(n:number)=>{const el=scroll.current;if(el){el.scrollLeft+=n*(unit==='week'?7:1)*tick;sync()}}
 const first=left+Math.round(view[0]*days),last=Math.min(right-1,left+Math.round(view[1]*days)-1)
 const at=(d:number)=>(d-left+.5)/days
 function mark(n:N){
  const s=schedule(n),start=s?.start??null,end=s?.end??null
  if(end===null)return <span {...textProps({variant:'BodySmall'})} className="timeline-unset" style={{left:view[0]*100+'%'}}>{unset}</span>
  if(start!==null&&!s?.milestone&&end>=start)return <TimelineBar start={at(start)} end={at(end)} window={view} startText={md(start)} endText={md(end)} label={kinds.span}/>
  return <TimelineMarker variant={s?.milestone?'Milestone':'Primary'} at={at(end)} window={view} dateText={md(end)} label={s?.milestone?kinds.milestone:kinds.due}/>
 }
 const reach=(id:string)=>scroll.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus()
 // 見出しの月は見えている期間の月。全期間は表示範囲全体の月。
 const month=(()=>{const [p,r]=unit==='all'?[left,right-1]:[first,last],a=new Date(p*dayMs),b=new Date(r*dayMs);const y=a.getUTCFullYear()+'年'+(a.getUTCMonth()+1)+'月'
  return a.getUTCMonth()===b.getUTCMonth()&&a.getUTCFullYear()===b.getUTCFullYear()?y:y+' – '+(b.getUTCFullYear()!==a.getUTCFullYear()?b.getUTCFullYear()+'年':'')+(b.getUTCMonth()+1)+'月'})()
 const monday=((4-((left%7)+7)%7)+7)%7 // 1970-01-01 は木曜。left から最初の月曜までの日数。
 const style={'--timeline-name':frozen+'px','--timeline-tick':tick+'px','--timeline-days':days,'--timeline-monday':monday} as React.CSSProperties
 return <div className="timeline" style={style}>
  <div className="timeline-tools">
   <ExpansionControl label="階層の開閉" expand={()=>t.set(branchIds(items))} collapse={()=>t.set([])} canExpand={branchIds(items).some(id=>!t.open.includes(id))} canCollapse={t.open.length>0}/>
   {/* 全期間からは単位を戻すだけにし、移動は単位の変更で動く効果に任せる（古い描画の目盛りで上書きしない）。 */}
   <Button onClick={()=>{if(unit==='all')setUnit('day');else toToday()}}>今日</Button>
   <Button behavior="Toggle" on={unit==='all'} change={on=>setUnit(on?'all':'day')}>全期間</Button>
   <span className="timeline-period"><IconButton label="前の期間" disabled={unit==='all'||view[0]<=0} onClick={()=>move(-1)}><Icon variant="Small" icon="previous-column"/></IconButton>
    <output {...textProps({variant:'BodyMedium'})}>{md(first)} – {md(last)}</output>
    <IconButton label="次の期間" disabled={unit==='all'||view[1]>=1} onClick={()=>move(1)}><Icon variant="Small" icon="next-column"/></IconButton></span>
   <SegmentedControl label="日程の単位" value={unit==='all'?'day':unit} change={v=>setUnit(v)} options={{day:'日',week:'週'}}/>
  </div>
  <div ref={scroll} className="timeline-scroll" onScroll={sync} role="treegrid" aria-label={label} onKeyDown={e=>t.keys(e,id=>requestAnimationFrame(()=>reach(id)))}>
   <div className="timeline-canvas" data-unit={unit}>
    <div className="timeline-axis" role="row">
     <span className="timeline-corner" role="columnheader"><span className="timeline-month"><span {...textProps({variant:'BodySmall',weight:'Semibold'})}>{month}</span>
      {today>=left&&today<right&&<span {...textProps({variant:'BodySmall'})}>今日 {new Date(today*dayMs).getUTCDate()}日</span>}</span>
      <SegmentedControl variant="Compact" label="名称の幅" value={ratio} change={setRatio} options={{Small:'小',Medium:'中',Large:'大'}}/></span>
     <span className="timeline-dates" role="columnheader" aria-label={md(left)+' – '+md(right-1)}>{unit==='all'?<span {...textProps({variant:'BodySmall'})} className="timeline-all">全期間</span>:
      Array.from({length:days},(_,i)=>{const d=left+i,wd=new Date(d*dayMs).getUTCDay()
       if(unit==='week'&&wd!==1&&i)return null
       const span=unit==='week'?Math.min(7-((wd+6)%7),days-i):1
       return <span key={d} className="timeline-date" data-today={d===today} aria-current={d===today?'date':undefined} style={{left:i/days*100+'%',width:span/days*100+'%'}}>
        {unit==='week'?<span {...textProps({variant:'BodySmall'})}>{md(d)} – {md(d+span-1)}</span>:<><span {...textProps({variant:'BodySmall'})}>{week[wd]}</span><strong {...textProps({variant:'BodySmall',weight:'Semibold'})}>{new Date(d*dayMs).getUTCDate()}</strong></>}</span>})}</span>
    </div>
    {today>=left&&today<right&&<span className="timeline-today" aria-hidden="true" style={{left:`calc(var(--timeline-name) + (100% - var(--timeline-name)) * ${at(today)})`}}/>}
    {!items.length?<div className="timeline-empty">{empty}</div>:t.rows.map(row=><TreeItem key={row.id} variant="Timeline" row={row} selected={row.id===selected} focused={row.id===t.focus}
     select={()=>{t.setFocus(row.id);select(row.id)}} toggle={()=>t.toggle(row.id)} schedule={mark(row.node)}>{render(row)}</TreeItem>)}
   </div>
  </div>
 </div>
}
