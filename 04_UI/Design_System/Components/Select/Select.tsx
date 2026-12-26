import {textProps} from '../Text/formats.ts'
import {useId} from 'react'
import {Popover} from '../../Components/Popover/Popover.tsx'
import {Menu} from '../Menu/Menu.tsx'
import {MenuItem} from '../MenuItem/MenuItem.tsx'
import {Icon} from '../Icon/Icon.tsx'
import './select.css'
/** Variant と描き方の対応はここだけで決める。Primary・Compact は入力欄の枠、Plain は枠なしで前景色を受け継ぐ。開いた一覧はどれも同じ独自のメニュー（Popover と Menu）。 */
export const selectVariants={Primary:'field',Compact:'field',Plain:'plain'} as const
export type SelectVariant=keyof typeof selectVariants
type Props = {label:string;value:string;disabled?:boolean|undefined;id?:string|undefined;labelId?:string|undefined;required?:boolean|undefined;'aria-invalid'?:boolean|undefined;'aria-describedby'?:string|undefined;set:(value:string)=>void}
type NativeProps = Props & {variant?:'Primary'|'Compact';options:Record<string,string>;pinned?:boolean|undefined}
/** Plain の候補。supplement はメニューの中だけに示す補足（種別など）。図柄・Badge は Select の外側で組む。 */
export type SelectOption={id:string;name:string;supplement?:string|undefined;disabled?:boolean|undefined}
/** Plain は値を変える操作（change）と、管理への移動（manage）を分ける。 */
export type PlainProps={variant:'Plain';label:string;options:readonly SelectOption[];value:string;change:(id:string)=>void;manage?:(()=>void)|undefined;disabled?:boolean|undefined;pinned?:boolean|undefined}
export function Select(p:NativeProps|PlainProps){
 if(p.variant==='Plain')return <Plain {...p}/>
 return <Native {...p}/>
}
function Native({label,value,set,options,disabled,id,labelId,required,variant='Primary',pinned,...aria}:NativeProps){
 // Form Field の中（id あり）では名前を Form Field が持つ。それ以外は名前を枠の中に示す。どちらも「名前＋現在値」を読み上げ、必須は説明として伝える。
 // id だけを渡され名前の要素が分からないときは、label と現在値を名前にする。フォームの送信値は持たない（値は set で利用側へ渡す）。
 // 入力エラーは aria-invalid をボタンに付け、枠の色（Invalid の状態）とエラー文の describedby で伝える。
 const own=useId(),current=options[value]
 return <Popover label={label} pinned={pinned&&!disabled} trigger={props=><span className="field" data-variant={variant}>
  {!id&&<span {...textProps({variant:'BodyMedium'})} id={own+'n'}>{label}</span>}
  <button type="button" className="select-trigger" {...props} id={id} disabled={disabled} aria-invalid={aria['aria-invalid']||undefined} aria-describedby={[required&&own+'r',aria['aria-describedby']].filter(Boolean).join(' ')||undefined} aria-labelledby={id&&!labelId?undefined:(labelId??own+'n')+' '+own+'v'} aria-label={id&&!labelId?label+' '+(current??'未選択'):undefined}>
   <span {...textProps({variant:variant==='Compact'?'BodyMedium':'BodyLarge'})} id={own+'v'}>{current??'未選択'}</span><Icon variant="XXSmall" icon="down"/></button>{required&&<span className="visually-hidden" id={own+'r'}>必須</span>}</span>}>
  {close=><Menu>{Object.entries(options).map(([k,v])=><MenuItem key={k} current={k===value} onClick={()=>{close();if(k!==value)set(k)}}>{v}</MenuItem>)}</Menu>}
 </Popover>
}
/** 枠と通常の背景を持たず、置いた場所の文字色を受け継ぐ。Hover・Pressed は受け継いだ色を薄く重ね、焦点の枠も受け継いだ色を起点にする。
 *  名前は読み上げだけに使い、見た目は現在値と開く印。開いた一覧（Popover）は通常面の前景へ戻る。 */
function Plain({label,options,value,change,manage,disabled,pinned}:PlainProps){
 const current=options.find(x=>x.id===value)
 return <Popover label={label} pinned={pinned&&!disabled} trigger={props=><button type="button" className="select-plain" data-variant="Plain" {...props} disabled={disabled} title={current?.name} aria-label={label+'：'+(current?.name??'未選択')}>
  <span {...textProps({variant:'BodyMedium',weight:'Medium'})}>{current?.name??'未選択'}</span><Icon variant="XXSmall" icon="down"/></button>}>
  {close=><Menu>{manage&&<MenuItem icon="settings" next onClick={()=>{close();manage()}}>{label}を管理</MenuItem>}
  {options.map(x=><MenuItem key={x.id} disabled={x.disabled} current={x===current} supplement={x.supplement}
   onClick={()=>{close();if(x!==current)change(x.id)}}>{x.name}</MenuItem>)}</Menu>}
 </Popover>
}
