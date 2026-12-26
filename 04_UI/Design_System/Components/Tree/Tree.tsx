import {useId,useLayoutEffect,useRef,type KeyboardEvent,type ReactNode} from 'react'
import {TreeItem} from '../TreeItem/TreeItem.tsx'
import {useTree,type Expansion} from './useTree.ts'
import type {TreeNode,VisibleRow} from './model.ts'
import './tree.css'
export * from './model.ts'
export {useTree,type Expansion} from './useTree.ts'
/** 階層の基本。行の安定した ID・親子・深さ・可視の順序・開いている枝・選択・焦点・キーボード操作を持つ。
 *  Tree Grid と Timeline は同じ可視行（visibleRows）を直接使う。行の内容は利用側が render で渡し、業務の名前・状態は持たない。
 *  0件の表示は利用側が empty（State View など）で渡す。 */
export type TreeProps<N extends TreeNode>=Expansion&{
 label:string;items:readonly N[];selected?:string|null|undefined;select:(id:string)=>void
 render?:((row:VisibleRow<N>)=>ReactNode)|undefined;empty?:ReactNode|undefined
 /** Base は行の中の配置と、開いたときに行の下に出す内容（below）を利用側が渡す。 */
 variant?:'Primary'|'Base'|undefined;below?:((row:VisibleRow<N>)=>ReactNode)|undefined
 /** 選択が items の外（行の下の内容の中）にあるときの、その選択の祖先の ID（根から順）。
  *  選択が変わると開き、閉じている祖先の行に「選択を含む」印を残す。 */
 trail?:readonly string[]|undefined
 /** Base で、子の行がなくても行の下の内容を開閉する行。 */
 folds?:((node:N)=>boolean)|undefined
}
export function Tree<N extends TreeNode>({label,items,selected,select,render,empty,variant='Primary',below,trail,folds,...expansion}:TreeProps<N>){
 const t=useTree(items,expansion,selected,select,trail,folds),box=useRef<HTMLDivElement>(null)
 const reach=(id:string)=>box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus()
 const base=variant==='Base'&&below!==undefined,own=useId(),itemId=(id:string)=>own+'-'+id.replace(/[^\w-]/g,'_')
 // 本文の中に焦点があるまま枝が閉じたら（本文が消えたら）、焦点をその見出しの行へ戻す。
 const inside=useRef<string|null>(null)
 useLayoutEffect(()=>{const id=inside.current;if(!id)return
  const a=document.activeElement;if(a&&a!==document.body&&a.isConnected&&box.current?.contains(a))return
  if(!box.current?.querySelector(`[data-below="${CSS.escape(id)}"]`)){inside.current=null;reach(id)}})
 if(!items.length)return <div className="tree" data-empty="true">{empty}</div>
 const rows=t.rows.map(row=><TreeItem key={row.id} variant={variant} row={row} selected={row.id===selected} focused={row.id===t.focus}
   contains={!!trail&&row.expandable&&!row.expanded&&trail.includes(row.id)} below={below?.(row)} id={base?itemId(row.id):undefined}
   select={()=>{t.setFocus(row.id);select(row.id)}} toggle={()=>t.toggle(row.id)}>{render?render(row):row.node.label}</TreeItem>)
 const keys=(e:KeyboardEvent)=>t.keys(e,id=>requestAnimationFrame(()=>reach(id)))
 if(!base)return <div ref={box} className="tree" role="tree" aria-label={label} onKeyDown={keys}>{rows}</div>
 // Base で行の下に本文を出すときは、本文を tree の外の関連領域にする。tree は行（treeitem）だけを aria-owns で所有し、本文は所有しない。
 return <div ref={box} className="tree" data-variant="Base" onKeyDown={keys} onFocus={e=>{const b=(e.target as HTMLElement).closest<HTMLElement>('[data-below]');inside.current=b?.dataset.below??null}}>
  <div role="tree" aria-label={label} aria-owns={t.rows.map(r=>itemId(r.id)).join(' ')} className="tree-owner"/>{rows}</div>
}
