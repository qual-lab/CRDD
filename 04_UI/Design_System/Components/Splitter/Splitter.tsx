import {useRef} from 'react'
import './splitter.css'
export type SplitterOrientation='Horizontal'|'Vertical'
/** 隣り合う領域の境界。Horizontal は上下、Vertical は左右に分ける。値は利用側の単位（既定は割合）で、
 *  比率・上下限・開閉・狭い幅での切替・復元は利用側（親の方式）が持つ。ドラッグ中は length が返す長さを値の 100 として換算する。
 *  親の DOM の兄弟の数からは配置を推測しない。操作できないときは hidden で描かない。 */
export function Splitter({value,min=20,max=80,step=2,change,label,orientation='Vertical',length,hidden=false,state}:{value:number;min?:number;max?:number;step?:number;change:(v:number)=>void;label:string;orientation?:SplitterOrientation;length:()=>number;hidden?:boolean;state?:'hover'|'press'|'focus'|undefined}){
 const drag=useRef<{pointer:number;start:number;from:number}|null>(null)
 const clamp=(n:number)=>Math.min(max,Math.max(min,Math.round(n)))
 const vertical=orientation==='Vertical'
 const stop=(node:HTMLElement,restore:boolean)=>{const d=drag.current;if(!d)return;drag.current=null;if(node.hasPointerCapture(d.pointer))node.releasePointerCapture(d.pointer);if(restore)change(d.from)}
 return <div role="separator" className="split-handle" data-orientation={orientation} data-state={state} aria-label={label} aria-orientation={vertical?'vertical':'horizontal'} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} hidden={hidden} tabIndex={0}
  onKeyDown={e=>{
   // ドラッグ中の Esc はドラッグ前の値へ戻す。
   if(e.key==='Escape'&&drag.current){e.preventDefault();stop(e.currentTarget,true);return}
   const prev=vertical?'ArrowLeft':'ArrowUp',next=vertical?'ArrowRight':'ArrowDown'
   if([prev,next,'Home','End'].includes(e.key)){e.preventDefault();change(clamp(e.key==='Home'?min:e.key==='End'?max:value+(e.key===prev?-step:step)))}
  }}
  onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={pointer:e.pointerId,start:vertical?e.clientX:e.clientY,from:value}}}
  onPointerMove={e=>{const d=drag.current;if(!d||d.pointer!==e.pointerId)return
   const total=length();if(!(total>0))return
   change(clamp(d.from+((vertical?e.clientX:e.clientY)-d.start)/total*100))}}
  onPointerUp={e=>stop(e.currentTarget,false)}
  onPointerCancel={e=>stop(e.currentTarget,true)}
  onLostPointerCapture={e=>{if(drag.current)stop(e.currentTarget,false)}}/>
}
