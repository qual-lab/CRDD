import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import type {ComponentProps,ReactElement} from 'react'
import './icon_button.css'
/** Variant は behavior で一つだけ選ぶ。Primary（一回の操作）、Toggle（選択を保持し aria-pressed）、Navigation（機能の入口で、現在地を自身の印・面と aria-current で示す。置き場所の要素には依存しない）。
 *  Navigation の現在地は Toggle の選択ではなく、現在地を押し直しても外れない。aria-current と aria-pressed は同時に持たない（型で禁止する）。 */
type Variant={behavior?:'Action';on?:never;change?:never;current?:never}
 |{behavior:'Toggle';on:boolean;change:(next:boolean)=>void;onClick?:never;current?:never}
 |{behavior:'Navigation';current?:boolean;on?:never;change?:never}
/** 操作領域・状態・Tooltip・名前だけを持つ。中身は Icon または Avatar を一つだけ受け取り、寸法は中身の Variant と自身の余白で決まる。操作できる要素を入れない。 */
export function IconButton({behavior,on,change,current,onClick,label,children,onFocus,onBlur,onPointerEnter,onPointerLeave,...props}:Omit<ComponentProps<'button'>,'children'|'title'|'aria-label'|'aria-pressed'|'aria-current'> & Variant & {label:string;children:ReactElement;icon?:never}){
 const navigation=behavior==='Navigation'
 return <Tooltip label={label}>{tip=><button type="button" className="action icon" {...props} data-variant={navigation?'Navigation':behavior==='Toggle'?'Toggle':'Primary'} aria-pressed={behavior==="Toggle"?on:undefined} aria-current={navigation&&current?'page':undefined} onClick={behavior==="Toggle"?()=>change(!on):onClick} aria-label={label} onFocus={e=>{tip.onFocus?.(e);onFocus?.(e)}} onBlur={e=>{tip.onBlur?.(e);onBlur?.(e)}}
   onPointerEnter={e=>{tip.onPointerEnter?.(e);onPointerEnter?.(e)}} onPointerLeave={e=>{tip.onPointerLeave?.(e);onPointerLeave?.(e)}}>
    {children}
 </button>}</Tooltip>
}
