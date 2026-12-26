import {useId} from 'react'
import {textProps} from '../Text/formats.ts'
/** 項目群の見出し・説明・項目の間隔。Variant は Vertical（縦に並べる）と Horizontal（横に並べ、狭い幅では折り返す）。狭い幅は表示の条件であり Variant にしない。列の構成と画面幅に応じた配分は Form Layout が持つ。 */
export function FormGroup({label,description,variant='Vertical',children}:{label:string;description?:string;variant?:'Vertical'|'Horizontal';children:React.ReactNode}){
 const id=useId()
 return <fieldset className="form-group" data-variant={variant} aria-describedby={description?id:undefined}>
  <legend {...textProps({variant:'BodyMedium',weight:'Semibold'})}>{label}</legend>
  {description&&<small id={id}>{description}</small>}
  <div className="form-group-items">{children}</div>
 </fieldset>
}
