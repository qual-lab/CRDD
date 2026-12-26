import {useMemo,useState,useCallback,useLayoutEffect,useRef,type KeyboardEvent} from 'react'
import {visibleRows,treeKey,ancestorIds,type TreeNode,type VisibleRow} from './model.ts'
/** 開閉は利用側が持つ（expanded と change）か、部品の中で持つ（defaultExpanded）。同じ開閉の集合を一覧と日程で共有できる。 */
export type Expansion={expanded?:readonly string[]|undefined;defaultExpanded?:readonly string[]|undefined;change?:((ids:string[])=>void)|undefined}
export function useTree<N extends TreeNode>(items:readonly N[],{expanded,defaultExpanded,change}:Expansion,selected:string|null|undefined,select:(id:string)=>void,trail?:readonly string[],folds?:(node:N)=>boolean){
 const [own,setOwn]=useState<readonly string[]>(defaultExpanded??[])
 const open=expanded??own
 const set=useCallback((ids:string[])=>{if(!expanded)setOwn(ids);change?.(ids)},[expanded,change])
 const rows=useMemo(()=>visibleRows(items,new Set(open),folds),[items,open])
 const [focus,setFocus]=useState<string|null>(null)
 // 選択が変わったときだけ、その行が閉じた枝の中にあれば祖先を開く（描画の前に開き、閉じた状態を見せない）。
 // 最初の描画では利用側の開き方を優先して開かない。利用者が後で閉じた枝は開き直さない。
 const last=useRef(selected)
 useLayoutEffect(()=>{
  if(last.current===selected)return
  last.current=selected
  if(!selected||rows.some(r=>r.id===selected))return
  // 選択が items の中にあればその祖先を開き、items の外にあるときだけ利用側が渡した祖先（trail）を開く。
  const path=ancestorIds(items,selected)
  const up=(path.length?path:trail??[]).filter(id=>!open.includes(id))
  if(up.length)set([...open,...up])
 },[selected])
 // 焦点の行が可視行から消えたら、選択中の行か先頭へ移す。
 const current=rows.some(r=>r.id===focus)?focus:rows.some(r=>r.id===selected)?selected!:rows[0]?.id??null
 const toggle=useCallback((id:string)=>set(open.includes(id)?open.filter(x=>x!==id):[...open,id]),[open,set])
 function keys(e:KeyboardEvent,scroll?:(id:string)=>void){
  // 行自身へのキーだけを扱い、行の中や周りの操作部品（名称の幅の切替など）のキーを奪わない。
  if(!current||!(e.target as HTMLElement).matches?.('[data-row]'))return
  if(e.key==='Enter'||e.key===' '){e.preventDefault();select(current);return}
  const next=treeKey(e.key,rows,current)
  if(!next)return
  e.preventDefault()
  if(next.toggle)toggle(next.toggle)
  if(next.focus){setFocus(next.focus);scroll?.(next.focus)}
 }
 return {rows,open,set,toggle,focus:current,setFocus,keys} as {rows:VisibleRow<N>[];open:readonly string[];set:(ids:string[])=>void;toggle:(id:string)=>void;focus:string|null;setFocus:(id:string)=>void;keys:typeof keys}
}
