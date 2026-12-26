import './text.css'
import {textProps,type FormatProps} from './formats.ts'
export {textProps,variants as textVariants,weights as textWeights,families as textFamilies,type Variant as TextVariant,type Weight as TextWeight} from './formats.ts'
import type {ReactNode} from 'react'
export function Text({children,...props}:FormatProps & {children:ReactNode}){
 const Tag=props.variant==='MonoMedium'?'code':'span'
 return <Tag {...textProps(props)}>{children}</Tag>
}
