import {textProps} from '../../Components/Text/formats.ts'
import {useLayoutEffect,useRef,type ReactNode} from 'react'
export function Dialog({title,cancel,children,full=false}:{full?:boolean;title:string;cancel:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
   const node=ref.current!,origin=document.activeElement
   node.showModal()
   return ()=>{node.close();if(origin instanceof HTMLElement&&origin.isConnected)origin.focus({preventScroll:true})}
 },[])
 return <dialog data-full={full} ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();cancel()}}>
   <strong {...textProps({variant:'HeadingMedium'})}>{title}</strong>{children}
 </dialog>
}
