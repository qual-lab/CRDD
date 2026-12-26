import {useId,useLayoutEffect,useRef,useState,type HTMLAttributes,type ReactNode} from 'react'
import './tooltip.css'

// 別の操作へ移ったら、待機中の説明も含めて前の起点を解放する。
const active=new WeakMap<Document,()=>void>()

type Trigger=Pick<HTMLAttributes<HTMLElement>,'onPointerEnter'|'onPointerLeave'|'onFocus'|'onBlur'|'aria-describedby'>
type Props={label:string;children:(events:Trigger)=>ReactNode;description?:boolean}
export function Tooltip({label,children,description=false}:Props){
 const id=useId(),tip=useRef<HTMLSpanElement>(null)
 const [anchor,set]=useState<HTMLElement|null>(null)
 const close=()=>set(null)
 useLayoutEffect(()=>{
  const box=tip.current
  if(!box||!anchor)return
  const doc=anchor.ownerDocument
  active.get(doc)?.()
  const timer=window.setTimeout(()=>{
   if(!anchor.isConnected||!anchor.offsetWidth||!anchor.matches(':hover,:focus-visible'))return close()
   box.showPopover()
   const r=anchor.getBoundingClientRect()
   const x=r.left+(r.width-box.offsetWidth)/2
   const y=r.bottom+6+box.offsetHeight>innerHeight?r.top-6-box.offsetHeight:r.bottom+6
   box.style.left=Math.max(5,Math.min(innerWidth-box.offsetWidth-5,x))+'px'
   box.style.top=Math.max(5,Math.min(innerHeight-box.offsetHeight-5,y))+'px'
  },320)
  function cancel(){
   clearTimeout(timer)
   if(box?.matches(':popover-open'))box.hidePopover()
   close()
  }
  active.set(doc,cancel)
  const dismiss=['scroll','resize','pointerdown','keydown','click','blur']
  for(const event of dismiss)window.addEventListener(event,close,true)
  return ()=>{
   if(active.get(doc)===cancel)active.delete(doc)
   clearTimeout(timer)
   for(const event of dismiss)window.removeEventListener(event,close,true)
   if(box.matches(':popover-open'))box.hidePopover()
  }
 },[anchor,label])
 return <>{children({
  onPointerEnter:e=>{if(e.pointerType!=='touch')set(e.currentTarget)},
  onPointerLeave:close,onBlur:close,
  onFocus:e=>{if(e.currentTarget.matches(':focus-visible'))set(e.currentTarget)},
  ...(description?{'aria-describedby':id}:{})
 })}<span ref={tip} id={id} popover="manual" role="tooltip" className="hint">{label}</span></>
}
