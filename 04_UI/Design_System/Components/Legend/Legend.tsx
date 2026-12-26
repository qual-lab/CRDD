import type {ReactNode} from 'react'
import './legend.css'
/** 凡例の並び。項目は Legend Item を子に置く。配置（Primary は横に並べて折り返す、Vertical は縦）・間隔・折返しを持ち、
 *  一つの凡例を複数の図で共有できる。図（Bar Chart など）とは独立し、系列の型に依存しない。 */
export type LegendVariant='Primary'|'Vertical'|'Spread'
export function Legend({label,variant='Primary',children}:{label:string;variant?:LegendVariant;children:ReactNode}){
 return <div className="legend" data-variant={variant} role="group" aria-label={label}>{children}</div>
}
