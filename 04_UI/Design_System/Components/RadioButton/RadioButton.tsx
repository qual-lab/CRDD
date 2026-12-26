import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
/** 単独で、選択印・名前・説明・無効・Focus が成り立つ。排他の範囲（name）・見出し・候補の消失は Radio Group が持つ。 */
export function RadioButton({name,id,label,description,checked,disabled,change}:{name:string;id:string;label:string;description?:string|undefined;checked:boolean;disabled?:boolean|undefined;change:(id:string)=>void}){
 const own=useId()
 // 名前は label の文だけ、説明は aria-describedby で別に読ませる（Checkbox と同じ）。
 return <label className="choice radio-choice"><input type="radio" name={name} value={id} checked={checked} disabled={disabled} aria-labelledby={own+'-label'} aria-describedby={description?own+'-hint':undefined} onChange={()=>change(id)}/><span {...textProps({variant:'BodyMedium'})}><span id={own+'-label'}>{label}</span>{description&&<small id={own+'-hint'}>{description}</small>}</span></label>
}
