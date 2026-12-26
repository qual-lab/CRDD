import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
/** 入力に渡す関連付け。id・必須・無効・Invalid・説明の参照は Form Field が決め、各入力はそのまま受け取る。 */
export type FieldInput={id:string;labelId:string;required:boolean;disabled:boolean;'aria-invalid':boolean|undefined;'aria-describedby':string|undefined}
type Props={label:string;description?:string;error?:string;required?:boolean;disabled?:boolean;children:(input:FieldInput)=>React.ReactNode}
/** 名前・必須・補足・エラーを一度ずつ示す。エラーは利用側が検証した後だけ渡す（未操作の空欄に初期エラーを出さない）。 */
export function FormField({label,description,error,required=false,disabled=false,children}:Props){
 const id=useId(),hint=id+'-hint',fault=id+'-error'
 const described=[description&&hint,error&&!disabled&&fault].filter(Boolean).join(' ')||undefined
 return <div className="form-field" data-disabled={disabled||undefined}>
  {/* 必須は入力の required 属性（Select は説明の文字）で読み上げる。見た目の「必須」は重ねて読ませない。labelId は名前を自分で組み立てる入力（Select）だけが使う。 */}
  <label htmlFor={id} id={id+'-label'} {...textProps({variant:'BodyMedium',weight:'Medium'})}>{label}{required&&<span aria-hidden="true">（必須）</span>}</label>
  {children({id,labelId:id+'-label',required,disabled,'aria-invalid':error&&!disabled?true:undefined,'aria-describedby':described})}
  {description&&<small id={hint}>{description}</small>}
  {error&&!disabled&&<small id={fault} role="alert">{error}</small>}
 </div>
}
