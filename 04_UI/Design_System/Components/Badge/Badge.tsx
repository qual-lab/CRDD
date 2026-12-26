import {textProps} from '../Text/formats.ts'
import type {ReactNode} from 'react'
import './badge.css'
export const badgeVariants=['Outlined','Filled','Dot','Plain'] as const
export const badgeStates=['Neutral','Accent','Success','Warning','Error','Muted'] as const
export type BadgeVariant=typeof badgeVariants[number]
export type BadgeState=typeof badgeStates[number]
// 外観ごとの文字書式。Outlined・Filled は BodySmall、Dot・Plain は BodyMedium。太さは Outlined だけ Regular。
const format={Outlined:{variant:'BodySmall',weight:'Regular'},Filled:{variant:'BodySmall',weight:'Medium'},Dot:{variant:'BodyMedium',weight:'Medium'},Plain:{variant:'BodyMedium',weight:'Medium'}} as const
/** 状態を短く示す表示専用の部品。業務の状態から意味（state）への変換は利用側が行う。 */
export function Badge({children,variant='Outlined',state='Neutral'}:{children:ReactNode;variant?:BadgeVariant;state?:BadgeState}){
 return <span {...textProps(format[variant])} className="tag" data-badge={variant} data-meaning={state.toLowerCase()}>{variant==='Dot'&&<span aria-hidden className="tag-mark"/>}{children}</span>
}
