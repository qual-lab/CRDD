import type {ComponentProps,ReactNode} from 'react'
import {Icon} from '../Icon/Icon.tsx'
import type {IconKey} from '../../Assets/Icons/symbols.ts'
/** 項目自身が持つのは状態（Hover・Pressed・Disabled・選択中）と並び（先頭の印・図柄、本文、補足、末尾の印）。並びと折り返しは MenuItem が決め、本文は省略せず折り返す。
 *  呼出し側は内容だけを渡す。current は選択肢の現在値で、先頭の「✓」を MenuItem が描く（焦点とは別）。管理などのコマンドは current を持たず、別画面へ進むものは next で末尾に「›」を出す。 */
type Props=Omit<ComponentProps<'button'>,'children'>&{children:ReactNode;icon?:IconKey|undefined;supplement?:ReactNode}&({current?:boolean|undefined;next?:false|undefined}|{next:true;current?:false|undefined})
export function MenuItem({current=false,children,icon,supplement,next=false,...props}:Props){
 return <button type="button" className="action menu" aria-current={current?'true':undefined} {...props} data-next={next||undefined}>
  {current&&<span className="menu-mark" aria-hidden="true">✓</span>}{icon&&<Icon variant="Small" icon={icon}/>}
  <span className="menu-label">{children}</span>{supplement!==undefined&&<small>{supplement}</small>}{next&&<span className="menu-next" aria-hidden="true">›</span>}
 </button>
}
