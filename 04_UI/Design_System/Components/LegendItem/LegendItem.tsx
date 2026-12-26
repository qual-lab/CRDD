import type {ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
import './legend_item.css'
/** 凡例の一項目。印（Square・Circle・Line・Arrow）・名前（必須）・値（任意）。値の 0 と「値なし」を区別する（0 は表示し、なしは何も出さない）。
 *  select を渡すと押せる項目（Default・Hover・Pressed・Disabled、焦点は重ねる）。表示だけの項目は無効の見た目を持たない。
 *  印の色は利用側が渡す（系列の自動配色か Semantic の意味色）。active は Arrow の強調（経路など）。 */
export type LegendMarker='Square'|'Circle'|'Line'|'Arrow'
export function LegendItem({variant='Square',label,value,color,select,disabled,active,state,dashed}:{
 variant?:LegendMarker;label:string;value?:ReactNode;color?:string|undefined;select?:(()=>void)|undefined;disabled?:boolean|undefined
 active?:boolean|undefined;state?:'hover'|'press'|'focus'|undefined;dashed?:boolean|undefined}){
 const mark=<span className="legend-item-marker" data-marker={variant} data-active={active||undefined} data-dashed={dashed||undefined} aria-hidden="true" style={color?{'--legend-color':color} as React.CSSProperties:undefined}/>
 const body=<>{mark}<span {...textProps({variant:'BodyMedium'})} className="legend-item-label">{label}</span>
  {value!==undefined&&value!==null&&<span {...textProps({variant:'BodyMedium'})} className="legend-item-value">{value}</span>}</>
 return select?<button type="button" className="legend-item" data-variant={variant} data-state={state} disabled={disabled} onClick={select}>{body}</button>
  :<span className="legend-item" data-variant={variant} data-display="true">{body}</span>
}
