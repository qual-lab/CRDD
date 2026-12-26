import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {TreeItem} from '../TreeItem/TreeItem.tsx'
import {useTree,type Expansion} from '../Tree/useTree.ts'
import type {TreeNode,VisibleRow} from '../Tree/model.ts'
import {textProps} from '../Text/formats.ts'
import './tree_grid.css'
/** 列の定義。先頭の列が階層（開閉と名称）を持つ。幅は CSS の grid の値、hideBelow は Tree Grid の幅がこの値より狭いときに隠す。 */
export type TreeColumn<N extends TreeNode=TreeNode>={id:string;label:string;width?:string|undefined;align?:'start'|'center'|'end'|undefined;hideBelow?:number|undefined;render:(row:VisibleRow<N>)=>ReactNode}
/** Tree に列を加える。列の定義・幅・揃え・固定の見出しを持ち、行は Tree と同じ可視行。列の名前・内容は利用側が渡す（業務の列を既定で持たない）。 */
export function TreeGrid<N extends TreeNode>({label,items,columns,selected,select,empty,...expansion}:Expansion&{
 label:string;items:readonly N[];columns:readonly TreeColumn<N>[];selected?:string|null|undefined;select:(id:string)=>void;empty?:ReactNode|undefined}){
 const t=useTree(items,expansion,selected,select),box=useRef<HTMLDivElement>(null),[width,measure]=useState(Infinity)
 useLayoutEffect(()=>{const el=box.current;if(!el)return
  const ro=new ResizeObserver(([e])=>{if(e)measure(e.contentRect.width)});ro.observe(el);return ()=>ro.disconnect()},[])
 const shown=columns.filter((c,i)=>!i||!(c.hideBelow&&width<c.hideBelow))
 const template=shown.map((c,i)=>c.width??(i?'auto':'minmax(0,1fr)')).join(' ')
 const reach=(id:string)=>box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus()
 return <div ref={box} className="tree-grid" style={{'--tree-columns':template} as React.CSSProperties}>
  <div className="tree-grid-scroll" role="treegrid" aria-label={label} aria-rowcount={t.rows.length+1} onKeyDown={e=>t.keys(e,id=>requestAnimationFrame(()=>reach(id)))}>
   <div className="tree-grid-header" role="row">{shown.map(c=><span key={c.id} role="columnheader" {...textProps({variant:'BodySmall'})} data-align={c.align}>{c.label}</span>)}</div>
   {!items.length?<div className="tree-grid-empty">{empty}</div>:t.rows.map(row=><TreeItem key={row.id} variant="Grid" row={row}
    selected={row.id===selected} focused={row.id===t.focus} select={()=>{t.setFocus(row.id);select(row.id)}} toggle={()=>t.toggle(row.id)}
    cells={shown.slice(1).map(c=><span key={c.id} className="tree-grid-value" data-align={c.align}>{c.render(row)}</span>)}>{shown[0]!.render(row)}</TreeItem>)}
  </div>
 </div>
}
