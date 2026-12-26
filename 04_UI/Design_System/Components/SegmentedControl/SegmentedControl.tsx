import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
import './segmentedControl.css'
/** Primary は標準の操作高、Compact は表の上などで並べる小さい寸法。項目数では選ばない。 */
export type SegmentedVariant='Primary'|'Compact'
type Props<K extends string>={label:string;options:Record<K,string>;value:K;change:(value:K)=>void;disabled?:readonly K[];variant?:SegmentedVariant}
export function SegmentedControl<K extends string>({label,options,value,change,disabled,variant='Primary'}:Props<K>){
 const name=useId()
 // 選択した項目だけを太字にする。太さは Text の指定で、色と面は Segmented Control が持つ。
 return <div className="segments" data-variant={variant} role="radiogroup" aria-label={label}>
  {(Object.keys(options) as K[]).map(id=><label key={id}>
    <input type="radio" name={name} value={id} checked={value===id} disabled={disabled?.includes(id)} onChange={()=>change(id)}/>
    <span {...textProps({variant:variant==='Compact'?'BodySmall':'BodyMedium',weight:value===id?'Bold':'Medium'})}>{options[id]}</span>
  </label>)}
 </div>
}
