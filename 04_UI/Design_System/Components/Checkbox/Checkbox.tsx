import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
type Props={label:string;checked:boolean;change:(value:boolean)=>void;disabled?:boolean|undefined;description?:string|undefined;error?:string|undefined}
/** 名前は label の文だけ、説明は aria-describedby で別に読ませる（説明を名前に混ぜない）。単独で、選択印・名前・説明・無効・Focus が成り立つ。グループの見出し・件数・グループ単位のエラーは Checkbox Group が持つ。 */
export function Checkbox({label,checked,change,disabled,description,error}:Props){
 const id=useId()
 const described=[description&&id+'-hint',error&&id+'-error'].filter(Boolean).join(' ')||undefined
 return <div className="check"><label className="choice">
  <input type="checkbox" checked={checked} disabled={disabled} aria-invalid={error?true:undefined}
    aria-labelledby={id+'-label'} aria-describedby={described} onChange={event=>change(event.currentTarget.checked)}/>
  <span {...textProps({variant:'BodyMedium'})}><span id={id+'-label'}>{label}</span>{description&&<small id={id+'-hint'}>{description}</small>}</span>
 </label>{error&&<small id={id+'-error'} role="alert">{error}</small>}</div>
}
