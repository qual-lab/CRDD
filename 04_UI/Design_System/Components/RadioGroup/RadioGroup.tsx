import {RadioButton} from '../RadioButton/RadioButton.tsx'
import {textProps} from '../Text/formats.ts'
import {useId} from 'react'
type Choice={id:string;label:string;description?:string;disabled?:boolean}
type Props={label:string;options:readonly Choice[];value:string|null;change:(value:string)=>void;description?:string;error?:string}
/** 見出し・説明・排他の範囲（name）・候補の消失の通知・グループのエラーを持つ。項目の見た目は Radio Button が持つ。 */
export function RadioGroup({label,options,value,change,description,error}:Props){
 const name=useId()
 const lost=value!==null&&!options.some(x=>x.id===value)
 const described=[description&&name+'-hint',(error||lost)&&name+'-error'].filter(Boolean).join(' ')||undefined
 return <fieldset className="radio" aria-describedby={described} aria-invalid={error||lost?true:undefined}><legend {...textProps({variant:'BodyMedium',weight:'Medium'})}>{label}</legend>
  {description&&<small id={name+'-hint'}>{description}</small>}
  {options.map(item=><RadioButton key={item.id} {...item} name={name} checked={value===item.id} change={change}/>)}
  {(error||lost)&&<small id={name+'-error'} role="alert">{error??'選択した候補がなくなりました。選び直してください。'}</small>}
 </fieldset>
}
