import {Checkbox} from '../Checkbox/Checkbox.tsx'
import {textProps} from '../Text/formats.ts'
import {useId} from 'react'
type Option={id:string;label:string;disabled?:boolean}
type Props={label:string;options:readonly Option[];selected:readonly string[];change:(ids:string[])=>void;description?:string;error?:string}
/** 見出し・選択の集約（件数）・グループのエラーを持つ。件数は変更できない選択済みの項目も含めて数え、その内訳を示す。 */
export function CheckboxGroup({label,options,selected,change,description,error}:Props){
 const id=useId()
 const picked=options.filter(x=>selected.includes(x.id)),fixed=picked.filter(x=>x.disabled).length
 const described=[id+'-count',description&&id+'-hint',error&&id+'-error'].filter(Boolean).join(' ')
 return <fieldset className="checks" aria-describedby={described} aria-invalid={error?true:undefined}><legend {...textProps({variant:'BodyMedium',weight:'Medium'})}>{label}</legend>
 <small id={id+'-count'}>選択 {picked.length} 件{fixed?'（変更できない '+fixed+' 件を含む）':''}／全 {options.length} 件</small>
 {description&&<small id={id+'-hint'}>{description}</small>}
 {options.map(x=><Checkbox key={x.id} label={x.label} disabled={!!x.disabled} checked={selected.includes(x.id)} change={v=>change(v?[...selected,x.id]:selected.filter(y=>y!==x.id))}/>)}
 {error&&<small id={id+'-error'} role="alert">{error}</small>}</fieldset>
}
