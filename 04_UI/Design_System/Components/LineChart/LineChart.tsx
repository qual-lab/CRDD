import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {useSeriesColors} from '../../Contracts/useSeries.ts'
import type {Series} from '../../Contracts/series.ts'
import './line_chart.css'
/** 系列。dashed は計画などの破線、until はその位置（x の添字）より先を描かない（実績を未来へ延ばさない）。 */
export type LineSeries=Series&{dashed?:boolean|undefined;until?:number|undefined}
export type LinePoint={x:string;values:Readonly<Record<string,number|null|undefined>>}
const nice=(max:number)=>{if(max<=0)return 1;const p=10**Math.floor(Math.log10(max)),n=max/p;return (n<=1?1:n<=2?2:n<=5?5:10)*p}
/** 折れ線の図。複数の系列、破線と実線、観測日（observed）、目盛・単位・終点の値の文字（直接の名前）を持つ。
 *  欠測（null）は 0 で結ばず線を切る。until より先は描かない。文字は図の幅で拡大縮小しない（実際の幅で座標を計算する）。
 *  色は系列 ID の自動配色か、系列ごとの意味色。0件・取得失敗は利用側の empty・failure（State View）。 */
export function LineChart({label,series,domain,points,observed,max,unit='',ticks=3,height=150,empty,failure,legend}:{
 label:string;series:readonly LineSeries[];domain?:readonly string[]|undefined;points:readonly LinePoint[]|null
 observed?:number|undefined;max?:number|undefined;unit?:string;ticks?:number;height?:number
 empty?:ReactNode;failure?:ReactNode;legend?:((colors:Record<string,string>)=>ReactNode)|undefined}){
 const ref=useRef<HTMLDivElement>(null),[width,measure]=useState(0),colors=useSeriesColors(ref,domain??series.map(s=>s.id),series)
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;const ro=new ResizeObserver(([e])=>{if(e)measure(Math.round(e.contentRect.width))});ro.observe(el);return ()=>ro.disconnect()},[])
 const ok=(v:number|null|undefined):v is number=>typeof v==='number'&&Number.isFinite(v)
 const body=():ReactNode=>{
  if(points===null)return failure
  if(!points.length)return empty
  const top=max??nice(Math.max(0,...points.flatMap(p=>series.map(s=>ok(p.values[s.id])?p.values[s.id]!:0))))
  const left=44,right=Math.max(left+40,width-64),bottom=height-24,headroom=12
  const x=(i:number)=>left+(right-left)*i/Math.max(1,points.length-1),y=(v:number)=>bottom-(bottom-headroom)*v/top
  const every=Math.max(1,Math.ceil(points.length/Math.max(2,Math.floor((right-left)/64))))
  const lines=series.map(s=>{
   const segs:string[]=[],dots:{i:number;v:number}[]=[];let open=false,last=null as {i:number;v:number}|null
   const live=(i:number)=>{const v=points[i]?.values[s.id];return ok(v)&&!(s.until!==undefined&&i>s.until)}
   points.forEach((p,i)=>{const v=p.values[s.id];if(!ok(v)||s.until!==undefined&&i>s.until){open=false;return}
    segs.push((open?'L':'M')+x(i)+' '+y(v));open=true;last={i,v}
    // 前後が欠測の1点は線にならないため、点の印で観測を示す（欠測を0で結ばない）。
    if(!live(i-1)&&!live(i+1))dots.push({i,v})})
   return {s,d:segs.join(' '),last,dots}
  })
  return <svg className="line-chart-plot" width={width} height={height} role="img" aria-label={label+'：'+lines.map(l=>l.s.label+(l.last?' '+points[l.last.i]!.x+' '+l.last.v+unit:' 値なし')).join('、')}>
   <g className="line-chart-grid">{Array.from({length:ticks},(_,k)=>{const v=top*k/(ticks-1)
    return <g key={k}><path className="line-chart-gridline" d={`M${left} ${y(v)} H${right}`}/><text className="line-chart-ticklabel" x={left-6} y={y(v)+4} textAnchor="end">{Math.round(v*10)/10}{unit}</text></g>})}</g>
   <path className="line-chart-axis" d={`M${left} ${bottom} H${right}`}/>
   {points.map((p,i)=>i%every&&i!==points.length-1?null:<text key={p.x} className="line-chart-ticklabel" x={x(i)} y={height-6} textAnchor="middle">{p.x}</text>)}
   {observed!==undefined&&observed>=0&&observed<points.length&&<path className="line-chart-observed" d={`M${x(observed)} ${headroom} V${bottom}`}/>}
   {lines.map(({s,d,last,dots})=><g key={s.id} className="line-chart-series" data-dashed={s.dashed||undefined} style={{'--line-color':colors[s.id]} as React.CSSProperties}>
    <path className="line-chart-line" d={d}/>
    {dots.filter(p=>p.i!==last?.i).map(p=><circle key={p.i} className="line-chart-point" data-isolated="" cx={x(p.i)} cy={y(p.v)}/>)}
    {last&&<><circle className="line-chart-point" data-isolated={dots.some(p=>p.i===last.i)?"":undefined} cx={x(last.i)} cy={y(last.v)}/><text className="line-chart-datalabel" x={x(last.i)+8} y={y(last.v)+4}>{s.label} {last.v}{unit}</text></>}
   </g>)}
  </svg>
 }
 return <div ref={ref} className="line-chart" role="group" aria-label={label}>{width>0&&body()}{points&&points.length>0&&legend?.(colors)}</div>
}
