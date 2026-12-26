import {textProps} from '../Text/formats.ts'
import type {ComponentProps} from 'react'
type Props=Pick<ComponentProps<'textarea'>,'id'|'placeholder'|'disabled'|'readOnly'|'required'|'rows'|'aria-describedby'|'aria-invalid'> & {label:string;value:string;set:(value:string)=>void;code?:boolean}
/** 高さは rows と最小高で決め、単行の操作高を当てない。書体は Text が持ち、設定の JSON などは code で等幅にする。 */
// labelId は Form Field から渡るが、textarea の名前は label の for で決まるため使わない。
export function TextArea({label,value,set,code=false,rows=3,labelId:_,...props}:Props & {labelId?:string|undefined}){
 return <textarea className="text-area" {...textProps({variant:code?'MonoMedium':'BodyLarge'})} {...props} rows={rows} aria-label={props.id?undefined:label} value={value} onChange={e=>set(e.target.value)}/>
}
