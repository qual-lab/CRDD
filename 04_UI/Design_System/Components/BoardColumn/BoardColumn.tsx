import {ExpansionControl} from '../ExpansionControl/ExpansionControl.tsx'
import type {ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
import './board_column.css'
/** Board の一列。見出し・件数・開閉・中身の縦スクロールを持つ。列ごとに独立してスクロールし、カードの本文はスクロールしない。
 *  開閉は狭い幅（collapsible）でだけ使い、列の開閉はカードの選択と別の操作。0件でも見出しと 0 を残し、中身は利用側の empty（State View など）。 */
export function BoardColumn({id,title,count,children,empty,collapsible=false,expanded=true,toggle,level=3}:{
 id?:string|undefined;title:string;count:number;children?:ReactNode;empty?:ReactNode|undefined
 collapsible?:boolean|undefined;expanded?:boolean|undefined;toggle?:(()=>void)|undefined
 /** 見出しの階層。狭い幅で開閉のボタンになっても、見出しとして残す。 */
 level?:2|3|4|undefined}){
 const H=`h${level}` as 'h3'
 const open=!collapsible||expanded
 const head=<><span {...textProps({variant:'BodyLarge',weight:'Semibold'})} className="board-column-title">{title}</span><span {...textProps({variant:'BodyMedium'})} className="board-column-count">{count}</span></>
 return <section className="board-column" data-column={id??title} data-collapsible={collapsible} data-open={open} aria-label={title}>
  {collapsible?<H className="board-column-heading"><button type="button" className="board-column-header" aria-expanded={open} onClick={toggle}><ExpansionControl variant="Item" expanded={open}/>{head}</button></H>
   :<H className="board-column-header">{head}</H>}
  <div className="board-column-stack" role="group" hidden={!open} tabIndex={0} aria-label={title}>{count?children:empty}</div>
 </section>
}
