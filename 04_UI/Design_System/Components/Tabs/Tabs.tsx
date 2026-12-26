import {useRef,type KeyboardEvent,type ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
import {Icon} from '../Icon/Icon.tsx'
import type {IconKey} from '../../Assets/Icons/symbols.ts'
/** 項目は文字だけ、または図柄と文字。図柄の寸法は Icon の Small（20px）で決め、数値では指定しない。 */
export type TabOption=string|{label:string;icon:IconKey}
/** 項目の要素の ID。TabPanel の aria-labelledby と対にする。 */
const tabId=(panel:string,value:string)=>panel+'-tab-'+value
/** Primary。同じ場所に出す内容を切り替える。押すと選択中の項目だけを更新し、表示する内容（パネル）は呼出し側が TabPanel で持つ。
 *  読み上げは tablist・tab・tabpanel。panel に TabPanel の id を渡すと、各項目が aria-controls でそのパネルを指す。
 *  項目ごとに別のパネルを持つ場合は、項目から id への対応を渡す。
 *  キーボードは選択中の項目にだけ Tab で入り、←→（Home・End）で項目を移ると同時に選ぶ。 */
export function Tabs<K extends string>({label,value,options,set,panel}:{label:string;value:K;options:Record<K,TabOption>;set:(value:K)=>void;panel?:string|Record<K,string>}){
 const list=useRef<HTMLDivElement>(null),keys=Object.keys(options) as K[]
 function move(e:KeyboardEvent<HTMLButtonElement>,id:K){
  const i=keys.indexOf(id),to={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:keys.length-1}[e.key]
  if(to===undefined)return
  e.preventDefault()
  const next=keys[(to+keys.length)%keys.length]!
  set(next)
  list.current!.querySelectorAll<HTMLButtonElement>(':scope>[role=tab]')[keys.indexOf(next)]!.focus()
 }
 return <div className="tabs" role="tablist" aria-label={label} ref={list}>{keys.map(id=>{const o=options[id],text=typeof o==='string'?o:o.label,on=id===value
  return <button {...textProps({variant:'BodyMedium',weight:on?'Bold':'Medium'})} type="button" role="tab" key={id} aria-selected={on} tabIndex={on?0:-1}
   {...(panel?((target:string)=>({id:tabId(target,id),'aria-controls':target}))(typeof panel==='string'?panel:panel[id]):{})} onClick={()=>set(id)} onKeyDown={e=>move(e,id)}>{typeof o==='string'?null:<Icon variant="Small" icon={o.icon}/>}{text}</button>})}</div>
}
/** Tabs が切り替える内容。id を Tabs の panel に、value に選択中の項目を渡す。 */
export function TabPanel({id,value,className,children}:{id:string;value:string;className?:string;children:ReactNode}){
 return <div role="tabpanel" id={id} aria-labelledby={tabId(id,value)} tabIndex={0} className={className}>{children}</div>
}
