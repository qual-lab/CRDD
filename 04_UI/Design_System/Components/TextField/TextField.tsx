import {textProps} from '../Text/formats.ts'
import {Icon} from '../Icon/Icon.tsx'
import type {ComponentProps} from 'react'
/** Primary は通常の入力、Search は検索の図柄とブラウザ標準の消去を持つ検索欄。 */
export type TextFieldVariant='Primary'|'Search'
type Props = {label:string;value:string;set:(value:string)=>void;variant?:TextFieldVariant}
type Native = Pick<ComponentProps<'input'>,'id'|'disabled'|'placeholder'|'readOnly'|'autoComplete'|'aria-describedby'|'aria-invalid'|'required'>
// labelId は Form Field から渡るが、input の名前は label の for で決まるため使わない。
export function TextField({label,value,set,variant='Primary',labelId:_,...props}:Props & Native & {labelId?:string|undefined}){
 const search=variant==='Search'
 // Form Field の中（id あり）では、名前・説明・エラーを Form Field が持つ。外側を label にせず、名前を重ねない。
 const inField=!!props.id
 const Root=inField?'span':'label'
 return <Root className="field" data-variant={variant}>{search?<Icon variant="Small" icon="search"/>:inField?null:<span {...textProps({variant:'BodyMedium'})}>{label}</span>}
  <input {...textProps({variant:'BodyMedium'})} {...props} type={search?'search':'text'} value={value} placeholder={search?props.placeholder??label:props.placeholder===label?undefined:props.placeholder} aria-label={inField?undefined:label} onChange={e=>set(e.target.value)}/></Root>
}
