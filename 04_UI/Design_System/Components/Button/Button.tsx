import type {ComponentProps} from 'react'
import './button.css'
import {Text} from '../Text/Text.tsx'
export type ButtonBase=Omit<ComponentProps<'button'>,'className'|'aria-pressed'>
export type Behavior={behavior?:'Action';on?:never;change?:never}|{behavior:'Toggle';on:boolean;change:(next:boolean)=>void;onClick?:never}
export type ButtonVariant='primary'|'secondary'|'danger'
/** 一回の操作は primary／secondary／danger、選択を保持する切替は behavior="Toggle"（Variant Toggle）。 */
export function Button({variant='secondary',children,behavior,on,change,onClick,...props}:ButtonBase & Behavior & {variant?:ButtonVariant}){
 return <button type="button" className={'action '+(behavior==='Toggle'?'toggle':variant)} {...props} aria-pressed={behavior==='Toggle'?on:undefined} onClick={behavior==='Toggle'?()=>change(!on):onClick}><Text variant="BodyMedium" weight={behavior!=='Toggle'&&variant==='primary'?'Semibold':undefined}>{children}</Text></button>
}

