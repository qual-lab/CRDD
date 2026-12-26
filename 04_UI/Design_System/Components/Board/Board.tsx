import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {BoardColumn} from '../BoardColumn/BoardColumn.tsx'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import './board.css'
export type BoardLane={id:string;title:string;items:readonly ReactNode[];empty?:ReactNode|undefined}
/** 列の並びと横スクロールを持つ。列の幅は見える列の数で等分し、列ごとに中身を縦にスクロールする。ドラッグは持たない。
 *  狭い幅（narrowBelow 未満）では列を縦に積み、列の開閉（expanded・toggle）で読む。reveal を変えると、その列と選択中のカードを見える位置へ戻す。
 *  列の名前・順序・カードの内容は利用側が渡す（業務の列を既定で持たない）。左右の矢印キーと前後の列の操作は列単位で横に移動する。
 *  tools は前後の列の操作と同じ行に置く利用側の操作（表示対象の切替など）。 */
export function Board({label,lanes,expanded,toggle,reveal,narrowBelow=600,tools}:{
 label:string;lanes:readonly BoardLane[];expanded?:readonly string[]|undefined;toggle?:((id:string)=>void)|undefined
 reveal?:{lane:string;key:number}|undefined;narrowBelow?:number|undefined;tools?:ReactNode|undefined}){
 const box=useRef<HTMLDivElement>(null),[width,measure]=useState(0),[visible,fit]=useState(1),[edge,setEdge]=useState({start:true,end:true})
 // 見える列の数＝（幅＋間隔）÷（列の最小幅＋間隔）の切り捨て。1 以上、列の数以下。
 useLayoutEffect(()=>{const el=box.current;if(!el)return
  const ro=new ResizeObserver(([e])=>{if(!e)return;const w=e.contentRect.width,css=getComputedStyle(el)
   const min=parseFloat(css.getPropertyValue('--board-column'))||216,gap=parseFloat(css.getPropertyValue('--board-gap'))||8
   measure(w);fit(Math.max(1,Math.min(lanes.length||1,Math.floor((w+gap)/(min+gap)))))})
  ro.observe(el);return ()=>ro.disconnect()},[lanes.length])
 const narrow=width>0&&width<narrowBelow
 const column=()=>{const el=box.current;const c=el?.querySelector<HTMLElement>('.board-column');return c?c.offsetWidth+parseFloat(getComputedStyle(el!).columnGap||'0'):0}
 useLayoutEffect(()=>{
  const el=box.current;if(!el||!reveal)return
  const lane=el.querySelector<HTMLElement>(`[data-column="${CSS.escape(reveal.lane)}"]`);if(!lane)return
  // 列が見えていなければ、最も近い端まで送る（見えていれば動かさない）。
  if(!narrow){const l=lane.offsetLeft,r=l+lane.offsetWidth;if(l<el.scrollLeft)el.scrollLeft=l;else if(r>el.scrollLeft+el.clientWidth)el.scrollLeft=r-el.clientWidth}
  const card=lane.querySelector<HTMLElement>('[aria-pressed=true]'),stack=lane.querySelector<HTMLElement>('.board-column-stack')
  if(card&&stack&&!narrow)stack.scrollTop=Math.max(0,card.offsetTop-stack.offsetTop-(stack.clientHeight-card.offsetHeight)/2)
  else card?.scrollIntoView({block:'nearest'})
 },[reveal?.key,reveal?.lane,narrow,visible])
 const step=(gap:number)=>{const c=column();if(c)box.current!.scrollLeft=Math.round(box.current!.scrollLeft/c+gap)*c}
 // 前後の列の操作は、端に着いた側だけ無効にする。
 const track=()=>{const el=box.current;if(el)setEdge({start:el.scrollLeft<=0,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-1})}
 useLayoutEffect(track,[width,visible,lanes.length,narrow,reveal?.key])
 const paging=!narrow&&lanes.length>visible
 return <div className="board" data-narrow={narrow} style={{'--board-visible':visible} as React.CSSProperties}>
  {(paging||tools)&&<div className="board-tools">
   {paging&&<><IconButton label="前の列" disabled={edge.start} onClick={()=>step(-1)}><Icon variant="Small" icon="previous-column"/></IconButton>
    <IconButton label="次の列" disabled={edge.end} onClick={()=>step(1)}><Icon variant="Small" icon="next-column"/></IconButton></>}
   {tools&&<span className="board-tools-end">{tools}</span>}</div>}
  <div ref={box} className="board-lanes" role="region" aria-label={label} tabIndex={0} onScroll={track}
   onKeyDown={e=>{if(narrow||e.target!==e.currentTarget)return;if(e.key==='ArrowRight'){e.preventDefault();step(1)}if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}}}>
   {lanes.map(l=><BoardColumn key={l.id} id={l.id} title={l.title} count={l.items.length} empty={l.empty} collapsible={narrow}
    expanded={expanded?expanded.includes(l.id):true} toggle={()=>toggle?.(l.id)}>{l.items}</BoardColumn>)}
  </div>
 </div>
}
