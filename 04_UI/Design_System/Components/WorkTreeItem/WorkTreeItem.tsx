import type {ReactNode} from 'react'
import {Identifier} from '../Identifier/Identifier.tsx'
import {Badge,type BadgeState} from '../Badge/Badge.tsx'
import {textProps} from '../Text/formats.ts'
import './work_tree_item.css'
/** 計画と作業の一行の内容。Tree Item の中に置き、名称・表示用の Identifier・状態・補足を組み立てる。
 *  Variant は置く行に合わせて利用側が明示する（既定 Primary）。Primary は単独の行・Tree、Grid は列を持つ行（Tree Grid の名称の列）、Timeline は日程の行。
 *  Variant は行の中の表現（名称の折返し・省略、Identifier・補足の行）だけを変える。行の高さ・列の幅・階層・開閉・選択は Tree 系が持ち、置き場所の要素は参照しない。
 *  状態の名前と意味（Success など）、補足の文言は利用側が渡す。prefix は絞り込みで親が見えないときの親の表示（例：親の Identifier）。Grid では状態を列に置くため status を渡さない。 */
export type WorkStatus={label:string;meaning:BadgeState}
export type WorkTreeItemVariant='Primary'|'Grid'|'Timeline'
export function WorkTreeItem({variant='Primary',name,identifier,prefix,status,supplement,level='Task'}:{
 variant?:WorkTreeItemVariant|undefined
 name:string;identifier:string;prefix?:string|undefined;status?:WorkStatus|undefined;supplement?:ReactNode|undefined
 /** 階層の段。Milestone は名称を強く、Task は標準。表示の差だけで、業務の判定は持たない。 */
 level?:'Milestone'|'Objective'|'Task'|undefined}){
 return <span className="work-tree-item" data-variant={variant} data-level={level}>
  <span {...textProps({variant:'BodyLarge',weight:level==='Task'?'Medium':'Semibold'})} className="work-tree-item-name">{name}</span>
  <span className="work-tree-item-meta">{prefix&&<><Identifier value={prefix}/><span aria-hidden="true">/</span></>}<Identifier value={identifier}/>
   {status&&<Badge variant="Dot" state={status.meaning}>{status.label}</Badge>}
   {supplement!==undefined&&<span {...textProps({variant:'BodySmall'})} className="work-tree-item-supplement">{supplement}</span>}</span>
 </span>
}
