import {useId} from 'react'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import {Select} from '../Select/Select.tsx'
import {zoomChoices,zoomBounds,nextZoom,clampZoom} from '../../Contracts/zoom.ts'
import './zoom_control.css'
export {zoomSteps,nextZoom,zoomChoices,clampZoom} from '../../Contracts/zoom.ts'
/** 表示倍率の操作の組：縮小・倍率の選択・拡大・全体表示。対象（どの表示を拡縮するか）・現在の倍率・許容範囲・押した後の処理は利用側が渡す。
 *  倍率は百分率（100 が原寸）。刻みは 10〜800% の共通の段を許容範囲で絞り、段の間（連続操作で得た 73% など）からは指定方向の次の段へ進む。
 *  倍率の選択欄は名前を枠に出さず（読み上げは「倍率 100%」）、段の間の倍率もそのまま表示する。下限・上限では該当する操作だけを実際の無効にする。disabled は組全体を無効にする（対象がないときなど）。 */
export function ZoomControl({label='表示倍率',value,min=10,max=800,change,fit,disabled=false}:{label?:string;value:number;min?:number;max?:number;change:(percent:number)=>void;fit?:(()=>void)|undefined;disabled?:boolean}){
 const id=useId()
 const current=clampZoom(value,min,max),{minimum,maximum}=zoomBounds(current,min,max)
 const choices=zoomChoices(current,min,max),shown=String(Math.round(current))
 const options=Object.fromEntries(choices.map(c=>[String(c),c+'%']))
 return <span className="zoom-control" role="group" aria-label={label} data-disabled={disabled||undefined}>
  <IconButton label="縮小" disabled={disabled||minimum} onClick={()=>change(nextZoom(current,-1,min,max))}><Icon variant="Small" icon="zoom-out"/></IconButton>
  <Select variant="Compact" id={id} label="倍率" value={shown} options={options} disabled={disabled} set={v=>change(Number(v))}/>
  <IconButton label="拡大" disabled={disabled||maximum} onClick={()=>change(nextZoom(current,1,min,max))}><Icon variant="Small" icon="zoom-in"/></IconButton>
  {fit&&<IconButton label="全体表示" disabled={disabled} onClick={fit}><Icon variant="Small" icon="zoom-fit"/></IconButton>}
 </span>
}
