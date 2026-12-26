import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
import type {ComponentProps} from 'react'
type Props=Pick<ComponentProps<'input'>,'id'|'required'|'min'|'max'|'readOnly'|'disabled'|'aria-describedby'|'aria-invalid'> & {
 label:string;value:string;error?:string;change:(text:string)=>void
} & ({variant?:'Date'}|{variant:'DateTime';region:string})
/** Variant は Date（日付）と DateTime（地域を明示する日時）。外観は共有し、値の形式と地域の表示が違う。カレンダーと入力形式はブラウザ標準に任せ、開いたカレンダーはブラウザーが描く。Form Field の中（id あり）では名前・説明・エラーを Form Field が持つ。 */
export function DateField(props:Props){
 const own=useId()
 const {label,value,change,error,id,required,readOnly,disabled,min,max}=props,variant=props.variant??'Date'
 const errorId=own+'-error',regionId=own+'-region',region=props.variant==='DateTime'?props.region:undefined
 // Form Field の中でも地域を目に見える文で示し、渡された説明・エラーの参照の後ろへつなぐ。
 const described=[props['aria-describedby']??(error?errorId:undefined),id&&region?regionId:undefined].filter(Boolean).join(' ')||undefined
 const input=<input className="date-field" data-variant={variant} {...textProps({variant:'BodyLarge'})} id={id??own} type={variant==='Date'?'date':'datetime-local'} value={value} required={required} readOnly={readOnly} disabled={disabled} min={min} max={max}
   aria-invalid={props['aria-invalid']??(error?true:undefined)} aria-describedby={described} onChange={e=>change(e.currentTarget.value)}/>
 if(id)return region?<>{input}<small id={regionId}>{region}</small></>:input
 return <div className="calendar">
  <label htmlFor={own} {...textProps({variant:'BodyMedium'})}>{label}{props.variant==='DateTime'?'（'+props.region+'）':''}{required&&<span aria-hidden="true">（必須）</span>}</label>
  {input}
  {error&&<small role="alert" id={errorId}>{error}</small>}
 </div>
}
