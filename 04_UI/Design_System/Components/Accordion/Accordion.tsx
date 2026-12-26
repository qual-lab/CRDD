import './accordion.css'
import {useImperativeHandle,useState,type ReactNode,type Ref} from 'react'
import {AccordionItem,type AccordionTrigger} from '../AccordionItem/AccordionItem.tsx'
export type AccordionMode='Single'|'Multiple'
export type AccordionEntry={id:string;title:ReactNode;supplement?:ReactNode;count?:ReactNode;actions?:ReactNode;disabled?:boolean;body:ReactNode}
/** 開いている項目の集合の取得・設定。Single は「すべて開く」を持たない。一括の操作のボタンは利用側の Tool Bar に置く。 */
export type AccordionHandle={get:()=>string[];set:(ids:string[])=>void;expandAll?:()=>void;collapseAll:()=>void}
type Controlled={expanded:string[];change:(ids:string[])=>void;initial?:never}|{expanded?:never;change?:never;initial?:string[]}
/** 複数の見出しから必要な中身を開く。Single は一つずつ、Multiple は複数を同時に開ける。
 *  開いている集合は安定した ID で持ち、利用側が取得・外部から設定・復元できる。無効の項目は開閉だけを止める。 */
export function Accordion({items,mode='Multiple',trigger='Header',handle,expanded,change,initial=[]}:{items:AccordionEntry[];mode?:AccordionMode;trigger?:AccordionTrigger;handle?:Ref<AccordionHandle>}&Controlled){
 const [own,setOwn]=useState<string[]>(()=>mode==='Single'?initial.slice(0,1):initial)
 const open=expanded??own
 const update=(ids:string[])=>{const next=mode==='Single'?ids.slice(-1):ids;if(change)change(next);else setOwn(next)}
 const enabled=items.filter(i=>!i.disabled).map(i=>i.id)
 useImperativeHandle(handle,()=>({get:()=>open,set:update,...(mode==='Multiple'?{expandAll:()=>update([...new Set([...open.filter(id=>!enabled.includes(id)),...enabled])])}:{}),collapseAll:()=>update(open.filter(id=>!enabled.includes(id)))}))
 return <div className="accordion" data-mode={mode}>
  {items.map(i=><AccordionItem key={i.id} title={i.title} supplement={i.supplement} count={i.count} actions={i.actions} trigger={trigger} disabled={i.disabled}
   open={open.includes(i.id)} change={v=>update(v?[...open.filter(x=>x!==i.id),i.id]:open.filter(x=>x!==i.id))}>{i.body}</AccordionItem>)}
 </div>
}
