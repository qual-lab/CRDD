import {useId,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from 'react'
import './popover.css'
type Trigger={ref:RefObject<HTMLButtonElement|null>;onClick:()=>void;'aria-expanded':boolean;'aria-controls':string|undefined}
/** pinned は見本で開いた状態を並べて比べるときだけ使う。開いたまま流れの中に置き、外側の操作・Esc で閉じない。 */
type Props={label:string;trigger:(props:Trigger)=>ReactNode;children:(close:()=>void)=>ReactNode;pinned?:boolean|undefined}
export function Popover({label,trigger,children,pinned=false}:Props){
 const [state,set]=useState(false),open=pinned||state,origin=useRef<HTMLButtonElement>(null),box=useRef<HTMLDivElement>(null),id=useId()
 function close(){set(false);origin.current?.focus({preventScroll:true})}
 useLayoutEffect(()=>{
   if(!open||pinned)return
   const anchor=origin.current!,pane=box.current!
   const outside=(e:Event)=>{
     if(!pane.contains(e.target as Node)&&!anchor.contains(e.target as Node))set(false)
   }
   const escape=(e:KeyboardEvent)=>{
     if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close()}
   }
   function position(){
     const a=anchor.getBoundingClientRect(),bottom=innerHeight-a.bottom-10,top=a.top-10
     const above=pane.scrollHeight>bottom&&top>bottom
     pane.style.maxHeight=Math.max(0,above?top:bottom)+'px'
     pane.style.left=Math.max(6,Math.min(innerWidth-pane.offsetWidth-6,a.right-pane.offsetWidth))+'px'
     pane.style.top=(above?a.top-pane.offsetHeight-4:a.bottom+4)+'px'
   }
   position()
   const observer=new ResizeObserver(position)
   observer.observe(pane)
   document.addEventListener('pointerdown',outside,true)
   document.addEventListener('focusin',outside,true)
   document.addEventListener('keydown',escape,true)
   window.addEventListener('resize',position)
   window.addEventListener('scroll',position,true)
   return ()=>{
     observer.disconnect()
     document.removeEventListener('pointerdown',outside,true)
     document.removeEventListener('focusin',outside,true)
     document.removeEventListener('keydown',escape,true)
     window.removeEventListener('resize',position)
     window.removeEventListener('scroll',position,true)
   }
 },[open,pinned])
 return <>{trigger({ref:origin,'aria-expanded':open,'aria-controls':open?id:undefined,onClick:()=>set(!open)})}
 {open&&<div ref={box} id={id} className="options" data-pinned={pinned||undefined} role="group" aria-label={label}>{children(close)}</div>}</>
}
