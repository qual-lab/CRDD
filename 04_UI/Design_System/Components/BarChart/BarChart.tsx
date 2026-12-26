import {useRef,type ReactNode} from 'react'
import {useSeriesColors} from '../../Contracts/useSeries.ts'
import type {Series} from '../../Contracts/series.ts'
import {textProps} from '../Text/formats.ts'
import './bar_chart.css'
export type BarChartVariant='Primary'|'Grouped'|'Stacked'|'PercentStacked'
/** 一つの区分（行または列）。values は系列 ID ごとの値。null は欠測で、0 と区別して描かない。 */
export type BarDatum={id:string;label?:string|undefined;values:Readonly<Record<string,number|null|undefined>>}
const nice=(max:number)=>{if(max<=0)return 1;const p=10**Math.floor(Math.log10(max)),n=max/p;return (n<=1?1:n<=2?2:n<=5?5:10)*p}
/** 棒の図。Primary（系列一つの棒）／Grouped（系列を並べる）／Stacked（積み上げ）／PercentStacked（100％の積み上げ）。向き・色・軸・値の文字は指定。
 *  色は系列 ID で決め（元の系列集合 domain に対する位置）、並べ替え・絞り込み・追加で同じ系列の色を保つ。意味色は series の color で渡す。
 *  凡例とは独立し、同じ色を使う凡例は legend に渡す関数で組み立てる。0件・取得失敗は利用側の empty・failure（State View）。 */
export function BarChart({label,variant='Primary',orientation='horizontal',series,domain,data,thin=false,track=false,axis=false,values=false,unit='',empty,failure,legend,describe,valueText}:{
 label:string;variant?:BarChartVariant;orientation?:'horizontal'|'vertical';series:readonly Series[];domain?:readonly string[]|undefined
 data:readonly BarDatum[]|null;thin?:boolean;track?:boolean;axis?:boolean;values?:boolean;unit?:string
 empty?:ReactNode;failure?:ReactNode;legend?:((colors:Record<string,string>)=>ReactNode)|undefined
 /** 読み上げの文。省くと区分ごとに「系列 値」を並べる。 */
 describe?:((datum:BarDatum)=>string)|undefined
 /** 値の表示（values のとき）。省くと単一系列は値、複数系列は合計、PercentStacked は表示しない。 */
 valueText?:((datum:BarDatum)=>string)|undefined}){
 const ref=useRef<HTMLDivElement>(null),colors=useSeriesColors(ref,domain??series.map(s=>s.id),series)
 const body=():ReactNode=>{
  if(data===null)return failure
  if(!data.length)return empty
  const ok=(v:number|null|undefined):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0
  const total=(d:BarDatum)=>series.reduce((s,x)=>s+(ok(d.values[x.id])?d.values[x.id]!:0),0)
  const percent=variant==='PercentStacked',stacked=variant==='Stacked'||percent
  const max=percent?100:nice(Math.max(0,...data.map(d=>stacked?total(d):Math.max(0,...series.map(s=>ok(d.values[s.id])?d.values[s.id]!:0)))))
  const ticks=[0,.5,1].map(f=>f*max)
  const one=variant==='Primary'?series.slice(0,1):series
  const read=(d:BarDatum)=>describe?describe(d):(d.label?d.label+'：':'')+one.map(s=>s.label+' '+(ok(d.values[s.id])?d.values[s.id]+unit:'値なし')).join('、')
  // 横向きは名前・棒・値の列を全区分でそろえる（名前の長さで棒の開始位置を変えない）。目盛り線は棒の列だけに重ねる。
  const across=orientation==='horizontal'
  return <div className="bar-chart-plot" data-axis={axis} data-labels={data.some(d=>d.label!==undefined)}>
   {axis&&<div className="bar-chart-grid" aria-hidden="true" style={across?{gridRow:'1 / span '+data.length}:{gridColumn:'1 / span '+data.length}}>{ticks.map(t=><span key={t} className="bar-chart-gridline" style={orientation==='horizontal'?{left:t/max*100+'%'}:{bottom:t/max*100+'%'}}>
    <span {...textProps({variant:'BodySmall'})} className="bar-chart-ticklabel">{percent?t+'%':t+unit}</span></span>)}</div>}
   {data.map((d,row)=>{const sum=total(d)
    let offset=0
    const parts=one.map((s,i)=>{const v=d.values[s.id];if(!ok(v))return null
     const size=percent?(sum?v/sum*100:0):v/max*100,from=stacked?offset:0;if(stacked)offset+=size
     const box=stacked?{start:from,size}:{start:0,size,lane:i,lanes:one.length}
     return <span key={s.id} className="bar-chart-bar" data-series={s.id} style={{'--bar-start':box.start+'%','--bar-size':box.size+'%','--bar-lane':box.lane??0,'--bar-lanes':box.lanes??1,'--bar-color':colors[s.id]} as React.CSSProperties}/>})
    return <div key={d.id} className="bar-chart-datum" role="img" aria-label={read(d)} style={across?{gridRow:row+1}:{gridColumn:row+1}}>
     {d.label!==undefined&&<span {...textProps({variant:'BodyMedium'})} className="bar-chart-label">{d.label}</span>}
     <span className="bar-chart-band" data-track={track} data-empty={one.some(s=>ok(d.values[s.id]))&&!sum}>{parts}</span>
     {values&&<span {...textProps({variant:'BodySmall'})} className="bar-chart-datalabel">{valueText?valueText(d):percent?'':one.length===1?(ok(d.values[one[0]!.id])?d.values[one[0]!.id]+unit:'—'):sum+unit}</span>}
    </div>})}
  </div>
 }
 return <div ref={ref} className="bar-chart" data-variant={variant} data-orientation={orientation} data-thin={thin} aria-label={label} role="group">
  {body()}{data&&data.length>0&&legend?.(colors)}
 </div>
}
