import type {ReactNode,MouseEvent} from 'react'
import {textProps,type Variant as TextVariant,type Weight} from '../Text/formats.ts'
import {Icon} from '../Icon/Icon.tsx'
import {Pressable} from '../../Contracts/pressable.ts'
import './list_item.css'
/** 一覧の一行の見た目・構造・操作状態を持つ。並び・グループ・選択の方式は List、製品固有の内容は Custom 部品が持つ。
 *  Primary は表題と任意の補足、Compact は密な1行、Detailed は上の補足・表題・下の補足、Base は内部の並びを自由に置く。
 *  selected を渡した行は押せる行（button）になり、選択は背景と左端の印で示す。選択・Hover で文字の色・太さは変えない。焦点は重ねる。
 *  押せる行の中に別の操作を置かない（Trailing・Leading は読むだけの要素）。別の操作が要る場合は行の外か詳細へ置く。
 *  押せる行は中の部品へ押せる面の中であることを伝える（Identifier はコピーを出さない）。 */
export type ListItemVariant='Primary'|'Compact'|'Detailed'|'Base'
type Common={
 /** 先頭の要素。Center は行の中央に置き、Stretch は行の上端から下端まで（余白を含む）伸ばす。 */
 leading?:ReactNode;leadingAlign?:'Center'|'Stretch'
 trailing?:ReactNode;chevron?:boolean
 selected?:boolean|undefined;select?:((event:MouseEvent<HTMLButtonElement>)=>void)|undefined
 disabled?:boolean|undefined;state?:'hover'|'press'|'focus'|undefined
 className?:string|undefined;label?:string|undefined
 /** 表題・補足の行間。Tight は詰めて読む行（ファイルの一覧など）に使う。既定は Standard（Text の標準の行間）。 */
 lineSpacing?:'Standard'|'Tight'|undefined
}
type Text=ReactNode
export type ListItemProps=Common&(
 {variant?:'Primary';title:Text;supporting?:Text|undefined;children?:undefined}|
 {variant:'Compact';title:Text;children?:undefined}|
 {variant:'Detailed';overline?:Text|undefined;title:Text;supporting?:Text|undefined;children?:undefined}|
 {variant:'Base';children:ReactNode})
const format:Record<Exclude<ListItemVariant,'Base'>,Record<'overline'|'title'|'supporting',{variant:TextVariant;weight?:Weight}>>={
 Primary:{overline:{variant:'BodySmall'},title:{variant:'BodyLarge',weight:'Medium'},supporting:{variant:'BodySmall'}},
 Compact:{overline:{variant:'BodySmall'},title:{variant:'BodyMedium'},supporting:{variant:'BodySmall'}},
 Detailed:{overline:{variant:'BodyMedium'},title:{variant:'BodyLarge',weight:'Semibold'},supporting:{variant:'BodyMedium'}}
}
export function ListItem(props:ListItemProps){
 const {variant='Primary',leading,leadingAlign='Center',trailing,chevron,selected,select,disabled,state,className,label,lineSpacing}=props
 const line=(slot:'overline'|'title'|'supporting',value:Text)=>value!==undefined&&value!==null&&<span {...textProps(format[variant as 'Primary'][slot])} className={'list-item-'+slot}>{value}</span>
 const content=variant==='Base'?<span className="list-item-content">{props.children}</span>
  :<span className="list-item-content">{'overline' in props&&line('overline',props.overline)}{line('title',(props as {title:Text}).title)}{'supporting' in props&&line('supporting',props.supporting)}</span>
 const inner=<>{leading!==undefined&&<span className="list-item-leading" data-align={leadingAlign}>{leading}</span>}{content}
  {trailing!==undefined&&<span className="list-item-trailing">{trailing}</span>}
  {chevron&&<span className="list-item-chevron" aria-hidden="true"><Icon variant="Small" icon="right"/></span>}</>
 const common={className:'list-item'+(className?' '+className:''),'data-variant':variant,'data-state':state,'data-line-spacing':lineSpacing==='Tight'?'Tight':undefined}
 return selected!==undefined||select?<button type="button" {...common} aria-label={label} aria-pressed={!!selected} disabled={disabled} onClick={select}><Pressable.Provider value>{inner}</Pressable.Provider></button>
  :<div {...common} aria-label={label} aria-disabled={disabled||undefined}>{inner}</div>
}
