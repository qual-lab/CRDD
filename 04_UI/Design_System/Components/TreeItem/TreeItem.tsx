import {ExpansionControl} from '../ExpansionControl/ExpansionControl.tsx'
import {useId,type ReactNode,type MouseEvent,type KeyboardEvent} from 'react'
import './tree_item.css'
/** 階層の一行。Primary は単独の行、Grid は列を持つ行、Timeline は名称の領域と時間の領域を持つ行。
 *  Base はインデント・開閉・選択の面・Hover・焦点・キーだけを持ち、行の中の配置（children）と、開いたときに行の下に出す内容（below）を利用側が渡す。
 *  四つとも同じ可視行（深さ・開閉・順序）を使い、行の高さと選択の表示は Variant が持つ。
 *  開閉の印は選択しない。葉は開閉を出さず、名称の開始位置を兄弟と揃える。選択は背景と左端の印で示し、文字の色・太さは変えない。 */
export type TreeItemVariant='Primary'|'Grid'|'Timeline'|'Base'
type Row={id:string;depth:number;expandable:boolean;expanded:boolean;setSize?:number;position?:number}
export function TreeItem({variant='Primary',row,children,cells,schedule,below,selected=false,contains=false,focused=false,select,toggle,state,disabled,label,id}:{
 variant?:TreeItemVariant;row:Row;children:ReactNode
 /** Grid の2列目以降。列の幅・並びは Tree Grid が持つ。 */
 cells?:readonly ReactNode[]|undefined
 /** Timeline の時間の領域。 */
 schedule?:ReactNode|undefined
 /** Base だけ。開いたときに行の下に出す内容（子の行の代わりに、図などを置く）。行の選択・焦点の表示には含めない。 */
 below?:ReactNode|undefined
 selected?:boolean|undefined;focused?:boolean|undefined
 /** 閉じた枝の中に選択がある。背景は変えず、左端の印だけを残す。 */
 contains?:boolean|undefined
 select?:((event:MouseEvent<HTMLElement>|KeyboardEvent<HTMLElement>)=>void)|undefined;toggle?:(()=>void)|undefined
 /** 行の読み上げ名。省くと内容（名称・状態・補足）をそのまま読ませる。 */
 label?:string|undefined
 state?:'hover'|'press'|'focus'|undefined;disabled?:boolean|undefined
 /** treeitem の ID。Tree の Base が所有関係（aria-owns）を示すために渡す。 */
 id?:string|undefined
}){
 const lineId=useId()
 // 開閉の印は押せる範囲だが、別の操作対象にはしない（行の中に操作を入れ子にしない）。キーボードは行の左右の矢印で開閉する。
 const fold=<span className="tree-item-toggle" aria-hidden="true" data-expandable={row.expandable||undefined}
  onClick={row.expandable?e=>{e.stopPropagation();toggle?.()}:undefined}>{row.expandable&&<ExpansionControl variant="Item" expanded={!!row.expanded}/>}</span>
 const lead=<span className="tree-item-lead" style={{'--tree-depth':row.depth} as React.CSSProperties}>{fold}<span className="tree-item-content">{children}</span></span>
 const grid=variant==='Grid',time=variant==='Timeline'
 const common={
  className:'tree-item','data-variant':variant,'data-state':state,'data-picked':selected,'data-contains':contains||undefined,
  role:grid||time?'row':'treeitem','aria-level':row.depth+1,'aria-expanded':row.expandable?row.expanded:undefined,
  'aria-selected':selected,'aria-setsize':row.setSize,'aria-posinset':row.position,'aria-disabled':disabled||undefined,'aria-label':label,
  tabIndex:disabled?undefined:focused?0:-1,'data-row':row.id,
  onClick:(e:MouseEvent<HTMLElement>)=>{if(!disabled&&!window.getSelection()?.toString())select?.(e)}
 }
 // Base は選択・状態の表示を行の部分（line）に付け、行の下の内容には付けない。焦点は行全体（treeitem）が受ける。
 // 行の下の内容を押しても行を選ばない。
 if(variant==='Base'){const {'data-state':st,'data-picked':picked,'data-contains':has,onClick,...rest}=common
  // 読み上げ名は行の部分だけから作る（行の下の内容を名前に含めない）。無効の行は行の部分にも無効を示し、Hover を出さない。
  // 行の下の内容（本文）は treeitem の外の関連領域にする。図や操作を見出しの treeitem・押せる面の中に入れない。本文は見出しの名前を持つ region。
  const item=<div {...rest} id={id} aria-labelledby={label===undefined?lineId:undefined}><div className="tree-item-line" id={lineId} data-state={st} data-picked={picked} data-contains={has} data-disabled={disabled||undefined} onClick={onClick}>{lead}</div></div>
  if(!row.expanded||below===undefined)return item
  return <div className="tree-item-section">{item}<div className="tree-item-below" role="region" aria-labelledby={lineId} data-below={row.id}>{below}</div></div>}
 if(grid)return <div {...common}><span role="gridcell" className="tree-item-cell">{lead}</span>{cells?.map((c,i)=><span key={i} role="gridcell" className="tree-item-cell">{c}</span>)}</div>
 if(time)return <div {...common}><span role="gridcell" className="tree-item-name">{lead}</span><span role="gridcell" className="tree-item-schedule">{schedule}</span></div>
 return <div {...common}>{lead}</div>
}
