import type {HTMLAttributes,MouseEvent} from 'react'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import './expansion_control.css'
/** 開閉の操作の図柄と名前を一か所でそろえる汎用の部品。
 *  Primary：「すべて展開」と「すべて折り畳み」の2つの Icon Button の組。図柄は expand-all・collapse-all。どの項目を開閉するか・押せるかどうか・押した後の処理は利用側が渡し、押せないときは実際の無効にする。label は組の読み上げ名（例：「変更ファイルの開閉」）。
 *  Item：行ごとの開閉の図柄。閉じているとき右（right）、開いているとき下（down）を向く。開いているかどうかと開閉の処理は行（Tree Item・Accordion Item・Board Column・List の節など）が持ち、この部品は図柄・向き・読み上げ名だけをそろえる。
 *   label と toggle を渡すと、それ自体が開閉の Icon Button（aria-expanded 付き）になる。渡さないときは行の操作に添える飾り（aria-hidden）で、行の側が aria-expanded を持つ。
 *   図柄は Small（20px）に固定する（行・見出しに組み込む図柄は Small。文字の並びの中に置く Link・Identifier だけ XSmall）。 */
type Pair={variant?:'Primary';label?:string|undefined;expand:()=>void;collapse:()=>void;canExpand?:boolean;canCollapse?:boolean}
type Item={variant:'Item';expanded:boolean;label?:string|undefined;toggle?:(()=>void)|undefined;disabled?:boolean|undefined;
 onClick?:((event:MouseEvent<HTMLElement>)=>void)|undefined;className?:string|undefined}&Pick<HTMLAttributes<HTMLElement>,'aria-controls'>&{'data-state'?:string|undefined;'data-expandable'?:boolean|undefined}
export function ExpansionControl(props:Pair|Item){
 if(props.variant==='Item'){
  const {expanded,label,toggle,disabled,onClick,className,...rest}=props
  const glyph=<Icon variant="Small" icon={expanded?'down':'right'}/>
  if(label!==undefined&&toggle)return <IconButton {...rest} label={label} aria-expanded={expanded} disabled={disabled} onClick={toggle}>{glyph}</IconButton>
  return <span {...rest} className={'expansion-control'+(className?' '+className:'')} data-variant="Item" aria-hidden="true" onClick={onClick}>{glyph}</span>
 }
 const {label,expand,collapse,canExpand=true,canCollapse=true}=props
 return <span className="expansion-control" data-variant="Primary" role="group" aria-label={label}>
  <IconButton label="すべて展開" disabled={!canExpand} onClick={expand}><Icon variant="Small" icon="expand-all"/></IconButton>
  <IconButton label="すべて折り畳み" disabled={!canCollapse} onClick={collapse}><Icon variant="Small" icon="collapse-all"/></IconButton>
 </span>
}
