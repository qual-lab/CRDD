import {ExpansionControl} from '../ExpansionControl/ExpansionControl.tsx'
import {Children,type ReactNode} from 'react'
import type {Selection} from './selection.ts'
import {textProps} from '../Text/formats.ts'
import './list.css'
export function rangeSelection(prev:Selection,group:string,ids:string[],from:number,to:number,keep:boolean):Selection{
 const retained=group===prev.group?prev.ids.filter(id=>keep||!ids.includes(id)):[]
 return {group,ids:[...new Set([...retained,...ids.slice(Math.min(from,to),Math.max(from,to)+1)])]}
}
/** グループの見出し。count は件数（絞り込み中は shown / total）、extra は見出しに添える補足（読み取り専用の表示など）。
 *  toggle を渡したグループは見出しで開閉できる。畳んだグループは空ではない（0件の表示はしない）。 */
export type ListSection={id:string;name:string;label?:ReactNode;count?:{shown:number;total:number}|undefined;extra?:ReactNode;
 collapsed?:boolean|undefined;toggle?:(()=>void)|undefined;empty?:ReactNode;children?:ReactNode}
/** 集合・順序・グループ・選択の方式を持つ。行の見た目は List Item、製品固有の内容は Custom 部品が持つ。
 *  Primary は一つの並び、Section は見出し付きのグループの並び。選択なし・単一・複数は Variant ではなく利用側が指定する振る舞いで、
 *  範囲選択（rangeSelection）・グループ内の一括選択（bulk）・絞り込み外の選択の区別（scope）を共通に使う。
 *  一覧が空のときに出す State View は利用側が empty に渡す（データが0件か、絞り込みで0件かを利用側が決める）。 */
export function List(props:{label:string;variant?:'Primary';children?:ReactNode;empty?:ReactNode;sections?:undefined}|{label:string;variant:'Section';sections:readonly ListSection[];children?:undefined;empty?:ReactNode}){
 const {label,variant='Primary'}=props
 if(props.variant!=='Section')return <div className="list-body" data-variant="Primary" role="group" aria-label={label}>{Children.toArray(props.children).length?props.children:props.empty}</div>
 return <div className="list-body" data-variant={variant} aria-label={label} role="group">
  {props.sections.length?props.sections.map(s=>{
   const count=s.count&&(s.count.shown===s.count.total?s.count.total+' 件':s.count.shown+' / '+s.count.total+' 件')
   const head=<>{s.toggle&&<ExpansionControl variant="Item" expanded={!s.collapsed}/>}<span {...textProps({variant:'BodyMedium',weight:'Bold'})} className="list-section-name">{s.label??s.name}</span>
    {count&&<small {...textProps({variant:'BodySmall'})} className="list-section-count">{count}</small>}{s.extra!==undefined&&<span className="list-section-extra">{s.extra}</span>}</>
   return <section key={s.id} className="list-section" aria-label={s.name}>
    {s.toggle?<button type="button" className="list-section-header" aria-expanded={!s.collapsed} onClick={s.toggle}>{head}</button>:<div className="list-section-header">{head}</div>}
    {!s.collapsed&&<div className="list-section-items" role="group" aria-label={s.name}>{Children.toArray(s.children).length?s.children:s.empty}</div>}
   </section>})
  :props.empty}
 </div>
}
